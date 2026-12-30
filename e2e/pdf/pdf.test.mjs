// Build the book of `book/` with calibre (`ebook-convert`), and check what a reader of the PDF sees:
// the text, the links, the bookmarks, the header and the footer. See README.md.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

const execFileAsync = promisify(execFile);
const require = createRequire(import.meta.url);
const HONKIT_BIN = path.join(path.dirname(require.resolve("honkit/package.json")), "bin", "honkit.js");
const BOOK_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "book");
// Set it to keep the generated files, for example to look at them after a failure in CI
const OUTPUT_DIR = process.env.PDF_TEST_OUTPUT;

const buildBook = async (format, bookConfig = {}) => {
    const workDir = await mkdtemp(path.join(tmpdir(), "honkit-pdf-"));
    try {
        const bookDir = path.join(workDir, "book");
        await cp(BOOK_DIR, bookDir, { recursive: true });
        const configPath = path.join(bookDir, "book.json");
        const config = JSON.parse(await readFile(configPath, "utf8"));
        await writeFile(configPath, JSON.stringify({ ...config, ...bookConfig }));
        const file = path.join(workDir, `book.${format}`);
        await execFileAsync(process.execPath, [HONKIT_BIN, format, bookDir, file], { maxBuffer: 1024 * 1024 * 100 });
        const data = await readFile(file);
        if (OUTPUT_DIR) {
            await cp(file, path.join(OUTPUT_DIR, `book-${Object.keys(bookConfig).join("-") || "default"}.${format}`));
        }
        return data;
    } finally {
        await rm(workDir, { recursive: true, force: true });
    }
};

const readPDF = async (data) => {
    const loading = getDocument({ data: new Uint8Array(data), verbosity: 0 });
    const doc = await loading.promise;
    // Page number (from 1) of a link or a bookmark in the PDF
    const pageOf = async (dest) => {
        const explicit = typeof dest === "string" ? await doc.getDestination(dest) : dest;
        if (!explicit) {
            return null;
        }
        return typeof explicit[0] === "number" ? explicit[0] + 1 : (await doc.getPageIndex(explicit[0])) + 1;
    };
    const pages = [];
    for (let number = 1; number <= doc.numPages; number++) {
        const page = await doc.getPage(number);
        const [, , width, height] = page.view;
        const items = (await page.getTextContent()).items
            .filter((item) => item.str.trim() !== "")
            .map((item) => ({ text: item.str, x: item.transform[4], y: item.transform[5] }));
        const links = [];
        for (const annotation of await page.getAnnotations()) {
            if (annotation.subtype === "Link") {
                links.push(annotation.dest ? { page: await pageOf(annotation.dest) } : { url: annotation.unsafeUrl });
            }
        }
        const textOf = (list) => list.map((item) => item.text).join(" ");
        pages.push({
            number,
            width,
            height,
            links,
            text: textOf(items),
            // The margins of the page are 56pt
            header: items.filter((item) => item.y > height - 56),
            footer: items.filter((item) => item.y < 56),
            headerText: textOf(items.filter((item) => item.y > height - 56))
        });
    }
    const bookmarks = [];
    const readOutline = async (outline, depth) => {
        for (const item of outline ?? []) {
            bookmarks.push({ title: item.title, depth, page: await pageOf(item.dest) });
            await readOutline(item.items, depth + 1);
        }
    };
    await readOutline(await doc.getOutline(), 1);
    const { info } = await doc.getMetadata();
    await loading.destroy();
    return { pages, bookmarks, info };
};

// The size is in pt. calibre rounds it, so allow a difference of 1pt.
const assertPageSize = (page, [width, height]) => {
    assert.ok(
        Math.abs(page.width - width) <= 1 && Math.abs(page.height - height) <= 1,
        `the size of the page is ${page.width}x${page.height}, and it should be ${width}x${height}`
    );
};

describe("honkit pdf", () => {
    let pdf;
    // Page number of the page that has the text in its body
    const pageWith = (text) => {
        const page = pdf.pages.find((page) => page.text.includes(text));
        assert.ok(page, `"${text}" is in the PDF`);
        return page.number;
    };

    before(async () => {
        pdf = await readPDF(await buildBook("pdf"));
    });

    it("has the title and the author of book.json, and pages of A4", () => {
        assert.equal(pdf.info.Title, "PDF Test Book");
        assert.equal(pdf.info.Author, "HonKit");
        assertPageSize(pdf.pages[0], [595, 842]);
    });

    it("has the text of every page in the order of SUMMARY.md, and the glossary at the end", () => {
        const numbers = [
            "Table of Contents",
            "INTRO-TEXT",
            "CHAPTER-TEXT",
            "NESTED-TEXT",
            "DEEP-TEXT",
            "吾輩は猫である",
            "LONG-TEXT",
            "LAST-TEXT",
            "GLOSSARY-TEXT"
        ].map(pageWith);
        // Each page of the book starts a new page of the PDF, and the long chapter has 2 pages
        assert.deepEqual(numbers, [1, 2, 3, 4, 5, 6, 7, 8, 9]);
        assert.equal(pdf.pages.length, 9);
    });

    it("has bookmarks that go to the page of the chapter", () => {
        assert.deepEqual(pdf.bookmarks, [
            { title: "Introduction", depth: 1, page: pageWith("INTRO-TEXT") },
            { title: "Chapter One", depth: 1, page: pageWith("CHAPTER-TEXT") },
            { title: "Nested Section", depth: 2, page: pageWith("NESTED-TEXT") },
            { title: "Deep Page", depth: 3, page: pageWith("DEEP-TEXT") },
            { title: "日本語の章", depth: 1, page: pageWith("吾輩は猫である") },
            { title: "Long Chapter", depth: 1, page: pageWith("LONG-TEXT") }
        ]);
    });

    it("has a table of contents that links to every page", () => {
        assert.deepEqual(
            pdf.pages[0].links,
            [
                "INTRO-TEXT",
                "CHAPTER-TEXT",
                "NESTED-TEXT",
                "DEEP-TEXT",
                "吾輩は猫である",
                "LONG-TEXT",
                "GLOSSARY-TEXT"
            ].map((text) => ({ page: pageWith(text) }))
        );
    });

    it("keeps the links between pages, to a heading, to the glossary and to other sites", () => {
        assert.deepEqual(pdf.pages[pageWith("INTRO-TEXT") - 1].links, [
            { page: pageWith("NESTED-TEXT") },
            { page: pageWith("吾輩は猫である") },
            { page: pageWith("LAST-TEXT") },
            { url: "https://example.com/" },
            { page: pageWith("GLOSSARY-TEXT") }
        ]);
        assert.deepEqual(pdf.pages[pageWith("NESTED-TEXT") - 1].links, [{ page: pageWith("INTRO-TEXT") }]);
    });

    it("has the title of the chapter in the header", () => {
        const headers = pdf.pages.slice(0, 8).map((page) => page.headerText);
        assert.deepEqual(headers, [
            "",
            "Introduction",
            "Chapter One",
            "Nested Section",
            "Deep Page",
            "日本語の章",
            "Long Chapter",
            "Long Chapter"
        ]);
    });

    it("has the page number at the right of the footer", () => {
        for (const page of pdf.pages) {
            assert.deepEqual(
                page.footer.map((item) => item.text),
                [String(page.number)]
            );
            assert.ok(page.footer[0].x > page.width / 2, `the number of page ${page.number} is at the right`);
        }
    });
});

describe("ebookConvert in book.json", () => {
    it("passes the options to ebook-convert", async () => {
        const pdf = await readPDF(
            await buildBook("pdf", {
                ebookConvert: {
                    options: { "--title": "Title From Options" },
                    pdf: { "--paper-size": "a5", "--pdf-header-template": null }
                }
            })
        );
        assert.equal(pdf.info.Title, "Title From Options");
        // A5
        assertPageSize(pdf.pages[0], [420, 595]);
        assert.ok(pdf.pages.every((page) => page.header.length === 0 && page.footer.length === 1));
    });
});

describe("other formats", () => {
    it("makes an ePub file and a Mobi file", async () => {
        const [epub, mobi] = await Promise.all([buildBook("epub"), buildBook("mobi")]);
        assert.equal(epub.subarray(30, 58).toString(), "mimetypeapplication/epub+zip");
        assert.equal(mobi.subarray(60, 68).toString(), "BOOKMOBI");
    });
});
