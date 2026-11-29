import fs from "fs";
import path from "path";
import { buildFixture } from "./__helpers__/integration";

describe("book that names a default plugin by its package name", () => {
    it(
        "when book.json lists gitbook-plugin-search, the bundled search plugin is loaded once",
        async () => {
            const { outputDir, cleanup } = await buildFixture("plugin-alias");
            try {
                const html = fs.readFileSync(path.join(outputDir, "index.html"), "utf-8");
                const count = (text: string) => html.split(text).length - 1;
                expect(count('id="book-search-input"')).toBe(1);
                expect(count("gitbook/@honkit/honkit-plugin-search/search.js")).toBe(1);
            } finally {
                cleanup();
            }
        },
        60 * 1000
    );
});
