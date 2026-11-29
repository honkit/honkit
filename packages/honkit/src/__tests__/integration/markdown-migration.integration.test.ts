import fs from "fs";
import path from "path";
import { stripVTControlCharacters } from "util";
import { CliResult, runBuildCommand, runCommandInFixtureCopy } from "./__helpers__/cli";
import { getFixtureDir } from "./__helpers__/integration";

const fixtureName = "markdown-migration";

/**
 * The lines of the command, without colors. The path of each file is cut to its file name.
 */
const getLines = (result: CliResult) =>
    stripVTControlCharacters(`${result.stdout}\n${result.stderr}`)
        .split(/\r?\n/)
        .map((line) => line.trim().replace(/^(warn|info): \S*?[\\/]?([^\\/ ]*(?: [^\\/:]*)?\.md:\d+ )/, "$1: $2"))
        .filter((line) => line !== "");

const expectedPlaces = [
    `SUMMARY.md:4 "[Page with space](page with space.md)" will not be a link in HonKit 8. Put the address in <...>: "[Page with space](<page with space.md>)"`,
    `README.md:1 "#Introduction" will not be a heading in HonKit 8. Add a space after "#": "# Introduction"`,
    `README.md:3 "[the page](page with space.md)" will not be a link in HonKit 8. Put the address in <...>: "[the page](<page with space.md>)"`,
    `README.md:3 "![logo](my logo.png)" will not be a link in HonKit 8. Put the address in <...>: "![logo](<my logo.png>)"`,
    `README.md:5 "##Closed heading##" will not be a heading in HonKit 8. Add a space after "#": "## Closed heading ##"`,
    `README.md:16 "<code>\`</code>" will not be closed in HonKit 8, because the backtick starts inline code. Write the backtick as &#96;: "<code>&#96;</code>"`,
    `README.md:20 "[guide]: https://example.com/old" will be used in HonKit 8 instead of the definition on line 21. Remove this line`,
    `page with space.md:3 "###Deep heading" will not be a heading in HonKit 8. Add a space after "#": "### Deep heading"`
];

/**
 * Markdown that HonKit 8 reads differently: `honkit build` warns about it, and `honkit migrate` changes it.
 */
describe("markdown migration", () => {
    const timeout = 60 * 1000;

    it(
        "when a book has Markdown that HonKit 8 reads differently, the build warns with the file, the line and the change",
        async () => {
            const result = await runBuildCommand(fixtureName);
            try {
                expect(result.exitCode).toBe(0);
                const warnings = getLines(result).filter((line) => line.startsWith("warn: "));
                expect(warnings.slice(0, -2).sort()).toEqual(expectedPlaces.map((place) => `warn: ${place}`).sort());
                expect(warnings.slice(-2)).toEqual([
                    `warn: 8 places need a change before HonKit 8. Run "honkit migrate" to change them.`,
                    "warn: See https://honkit.netlify.app/migrate-markdown.html"
                ]);
            } finally {
                result.cleanup();
            }
        },
        timeout
    );

    it(
        "when `honkit migrate` runs, it lists the changes and changes only these places",
        async () => {
            const result = await runCommandInFixtureCopy("migrate", fixtureName);
            try {
                expect(result.exitCode).toBe(0);
                expect(getLines(result)).toEqual([
                    ...expectedPlaces.map((place) => `info: ${place}`),
                    "info: >> 8 places changed. The output of this version of HonKit stays the same.",
                    "info: See https://honkit.netlify.app/migrate-markdown.html"
                ]);
                const read = (fileName: string) => fs.readFileSync(path.join(result.outputDir, fileName), "utf8");
                expect(read("SUMMARY.md")).toMatchSnapshot("SUMMARY.md");
                expect(read("README.md")).toMatchSnapshot("README.md");
                expect(read("page with space.md")).toMatchSnapshot("page with space.md");
                expect(read("fine.md")).toBe(fs.readFileSync(path.join(getFixtureDir(fixtureName), "fine.md"), "utf8"));

            } finally {
                result.cleanup();
            }
        },
        timeout
    );
});
