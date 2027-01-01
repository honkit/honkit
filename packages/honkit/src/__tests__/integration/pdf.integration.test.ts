import fs from "fs";
import path from "path";
import * as cheerio from "cheerio";
import { runEbookCommand, type CliResult } from "./__helpers__/cli";
import { createFakeEbookConvert, type FakeEbookConvert } from "./__helpers__/ebookConvert";

/**
 * `honkit pdf` passes the header and footer of each page to ebook-convert of calibre as HTML
 * (`--pdf-header-template` and `--pdf-footer-template`). HonKit renders them from the theme
 * (`_layouts/ebook/pdf_header.html` and `pdf_footer.html`), inlines the CSS of the theme and of the book
 * into `style` attributes, and puts each template on one line.
 *
 * The test puts a fake `ebook-convert` first in PATH, so it does not need calibre.
 */

function getOption(args: string[], name: string): string {
    const prefix = `${name}=`;
    const arg = args.find((value) => value.startsWith(prefix));
    if (arg === undefined) {
        throw new Error(`ebook-convert did not receive ${name}: ${JSON.stringify(args)}`);
    }
    return arg.slice(prefix.length);
}

/**
 * The `style` attribute of every element in the body, by a CSS path of the element.
 * These attributes are what ebook-convert uses to draw the header and the footer.
 */
function getInlineStyles(html: string): Record<string, string | undefined> {
    const $ = cheerio.load(html);
    const styles: Record<string, string | undefined> = {
        html: $("html").attr("style"),
        body: $("body").attr("style")
    };
    $("body *").each((_index, element) => {
        const $element = $(element);
        const className = $element.attr("class");
        const parentClass = $element.parent().attr("class");
        const key = [parentClass && `.${parentClass}`, className ? `.${className}` : element.tagName]
            .filter(Boolean)
            .join(" > ");
        styles[key] = $element.attr("style");
    });
    return styles;
}

// The command runs ebook-convert without a shell, and Windows does not run a script as a command without a shell.
const itOnPosix = process.platform === "win32" ? it.skip : it;

describe("pdf", () => {
    let fake: FakeEbookConvert;
    let result: CliResult;

    beforeAll(async () => {
        fake = createFakeEbookConvert();
        if (process.platform !== "win32") {
            result = await runEbookCommand("pdf", "pdf", { env: fake.env });
        }
    }, 60 * 1000);

    afterAll(() => {
        result?.cleanup();
        fake.cleanup();
    });

    itOnPosix("builds the book and writes the file of ebook-convert", () => {
        expect(result.stderr).toBe("");
        expect(result.exitCode).toBe(0);
        expect(fs.existsSync(path.join(result.outputDir, "book.pdf"))).toBe(true);
    });

    itOnPosix("passes the header and the footer as one line of HTML, with the placeholders of ebook-convert", () => {
        const args = fake.readArgs();
        const header = getOption(args, "--pdf-header-template");
        const footer = getOption(args, "--pdf-footer-template");
        for (const template of [header, footer]) {
            expect(template).not.toContain("\n");
        }
        const $header = cheerio.load(header);
        const $footer = cheerio.load(footer);
        expect($header(".pdf-header").text().trim()).toBe("_SECTION_");
        expect($footer(".footer-pages-count").text().trim()).toBe("_PAGENUM_");
    });

    itOnPosix("inlines the CSS of the theme and of the book into style attributes", () => {
        const args = fake.readArgs();
        const header = getOption(args, "--pdf-header-template");
        const footer = getOption(args, "--pdf-footer-template");
        for (const template of [header, footer]) {
            // The stylesheets are read and inlined, not linked
            expect(cheerio.load(template)('link[rel="stylesheet"]').length).toBe(0);
        }
        // styles/pdf.css of the book
        expect(cheerio.load(header)(".pdf-header").attr("style")).toContain("color: #c00");
        expect(cheerio.load(footer)(".footer-pages-count").attr("style")).toContain("font-weight: bold");
        expect({ header: getInlineStyles(header), footer: getInlineStyles(footer) }).toMatchSnapshot();
    });
});
