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
});
