import fs from "fs";
import path from "path";
import { buildFixture } from "./__helpers__/integration";

/**
 * A language of LANGS.md is a link to a folder. The Markdown parser returns the link as a URL,
 * so a folder with Japanese or a space in its name comes percent-encoded, and HonKit finds the real folder.
 */
describe("multilingual book with Japanese and a space in the folder names", () => {
    it(
        "when LANGS.md links the folders, each language is built into its folder",
        async () => {
            const { outputDir, cleanup } = await buildFixture("multilingual-names");
            try {
                const read = (fileName: string) => fs.readFileSync(path.join(outputDir, fileName), "utf8");
                expect(read("日本語/index.html")).toContain("日本語の本");
                expect(read("English UK/index.html")).toContain("English book");
                // the index of the languages links both folders
                const index = read("index.html");
                expect(index).toContain("日本語");
                expect(index).toContain("English");
                expect(fs.readdirSync(outputDir).filter((name) => name.includes("%"))).toEqual([]);
            } finally {
                cleanup();
            }
        },
        60 * 1000
    );
});
