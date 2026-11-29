import fs from "fs";
import path from "path";
import { stripVTControlCharacters } from "util";
import { runBuildCommand } from "./__helpers__/cli";

/**
 * "markdown.parser": "legacy" in book.json: the book is converted by @honkit/markdown-legacy, the parser of HonKit 7.
 * HonKit does not include the package. Here it is found as a development dependency of this package.
 */
describe("legacy Markdown parser", () => {
    it(
        "when book.json chooses the legacy parser, Markdown is read as in HonKit 7 and the build does not warn",
        async () => {
            const result = await runBuildCommand("markdown-legacy");
            try {
                expect(result.exitCode).toBe(0);
                const read = (fileName: string) => fs.readFileSync(path.join(result.outputDir, fileName), "utf8");
                const index = read("index.html");
                // "#Introduction" without a space is a heading
                expect(index).toContain('<h1 id="introduction">Introduction</h1>');
                // an address with a space is a link, in the page and in the summary
                expect(index).toContain('<a href="page with space.html">the page</a>');
                // the tags are read before the backticks
                expect(read("page with space.html")).toContain("<code>`</code> and another <code>backtick</code>");
                expect(stripVTControlCharacters(`${result.stdout}\n${result.stderr}`)).not.toContain("warn:");
            } finally {
                result.cleanup();
            }
        },
        60 * 1000
    );
});
