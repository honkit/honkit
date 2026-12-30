import fs from "fs";
import path from "path";
import { loadHtml } from "@honkit/html";
import { buildFixture, expectOutputToMatchSnapshot } from "./__helpers__/integration";

describe("glossary book", () => {
    it(
        "when the book is built as a website, the output matches the snapshot",
        async () => {
            const { outputDir, cleanup } = await buildFixture("glossary");
            try {
                expectOutputToMatchSnapshot(outputDir, "glossary");
            } finally {
                cleanup();
            }
        },
        60 * 1000
    );

    it(
        "when a page has a term of the glossary, the link of the term has the id of a heading of the glossary",
        async () => {
            const { outputDir, cleanup } = await buildFixture("glossary");
            try {
                const $glossary = loadHtml(fs.readFileSync(path.join(outputDir, "GLOSSARY.html"), "utf8"));
                const headingIds = $glossary("h2[id]")
                    .toArray()
                    .map((heading) => $glossary(heading).attr("id"));
                const $page = loadHtml(fs.readFileSync(path.join(outputDir, "terms.html"), "utf8"));
                const termIds = $page("a.glossary-term")
                    .toArray()
                    .map((link) => decodeURIComponent($page(link).attr("href").split("#")[1]));
                expect(termIds).toContain("post_new-view");
                for (const termId of termIds) {
                    expect(headingIds).toContain(termId);
                }
            } finally {
                cleanup();
            }
        },
        60 * 1000
    );

    it(
        "when the book is built with --format ebook, the table of contents has a link to the glossary",
        async () => {
            const { outputDir, cleanup } = await buildFixture("glossary", { args: ["--format", "ebook"] });
            try {
                const $summary = loadHtml(fs.readFileSync(path.join(outputDir, "SUMMARY.html"), "utf8"));
                const hrefs = $summary(".toc a")
                    .toArray()
                    .map((link) => $summary(link).attr("href"));
                expect(hrefs).toEqual(["index.html", "terms.html", "chapter/nested.html", "GLOSSARY.html"]);
                expect(fs.existsSync(path.join(outputDir, "GLOSSARY.html"))).toBe(true);
            } finally {
                cleanup();
            }
        },
        60 * 1000
    );

    it(
        "when SUMMARY.md has a link to the glossary, the table of contents of an ebook has the link only once",
        async () => {
            const { outputDir, cleanup } = await buildFixture("glossary-in-summary", { args: ["--format", "ebook"] });
            try {
                const $summary = loadHtml(fs.readFileSync(path.join(outputDir, "SUMMARY.html"), "utf8"));
                const hrefs = $summary(".toc a")
                    .toArray()
                    .map((link) => $summary(link).attr("href"));
                expect(hrefs).toEqual(["index.html", "GLOSSARY.html"]);
            } finally {
                cleanup();
            }
        },
        60 * 1000
    );
});
