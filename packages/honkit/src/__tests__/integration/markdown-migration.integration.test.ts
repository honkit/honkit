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
    `SUMMARY.md:4 "[Page with space](page with space.md)" is not a link in CommonMark. Put the address in <...>: "[Page with space](<page with space.md>)"`,
    `README.md:1 "#Introduction" is not a heading in CommonMark. Add a space after "#": "# Introduction"`,
    `README.md:3 "[the page](page with space.md)" is not a link in CommonMark. Put the address in <...>: "[the page](<page with space.md>)"`,
    `README.md:3 "![logo](my logo.png)" is not a link in CommonMark. Put the address in <...>: "![logo](<my logo.png>)"`,
    `README.md:5 "##Closed heading##" is not a heading in CommonMark. Add a space after "#": "## Closed heading ##"`,
    `README.md:16 "<code>\`</code>" is not closed in CommonMark, because the backtick starts inline code. Write it as inline code: "\`\` \` \`\`"`,
    `README.md:18 "** strong **" is not an emphasis in CommonMark, because of the space inside of the marks. Move the space out: "**strong**"`,
    `README.md:18 "*emphasis *" is not an emphasis in CommonMark, because of the space inside of the marks. Move the space out: "*emphasis* "`,
    `README.md:34 "[guide]: https://example.com/old" is used in CommonMark instead of the definition on line 35. Remove this line`,
    // a file that the page includes
    `included.md:1 "##Included heading" is not a heading in CommonMark. Add a space after "#": "## Included heading"`,
    `included.md:3 "** Note:**" is not an emphasis in CommonMark, because of the space inside of the marks. Move the space out: "**Note:**"`,
    // a file that code in a list includes
    `in-list.md:1 "** note **" is not an emphasis in CommonMark, because of the space inside of the marks. Move the space out: "**note**"`,
    `page with space.md:3 "###Deep heading" is not a heading in CommonMark. Add a space after "#": "### Deep heading"`
];

/**
 * Markdown that HonKit 7 read differently from CommonMark: `honkit build` warns about links, and `honkit migrate` changes all places.
 */
describe("markdown migration", () => {
    const timeout = 60 * 1000;

    it(
        "when a book has links with a space in the address, the build warns with the file, the line and the change",
        async () => {
            const result = await runBuildCommand(fixtureName);
            try {
                expect(result.exitCode).toBe(0);
                const warnings = getLines(result).filter((line) => line.startsWith("warn: "));
                // Only links are reported. "page with space.md" is not in the book, because its link is not read.
                const links = expectedPlaces.filter((place) => place.includes("is not a link"));
                expect(warnings.slice(0, -2).sort()).toEqual(links.map((place) => `warn: ${place}`).sort());
                expect(warnings.slice(-2)).toEqual([
                    `warn: 3 links are not read as links. Run "honkit migrate" to change them.`,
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
                    "info: >> 13 places changed.",
                    "info: See https://honkit.netlify.app/migrate-markdown.html"
                ]);
                const read = (fileName: string) => fs.readFileSync(path.join(result.outputDir, fileName), "utf8");
                expect(read("SUMMARY.md")).toMatchSnapshot("SUMMARY.md");
                expect(read("README.md")).toMatchSnapshot("README.md");
                expect(read("page with space.md")).toMatchSnapshot("page with space.md");
                expect(read("parts/included.md")).toMatchSnapshot("parts/included.md");
                expect(read("parts/in-list.md")).toBe("a **note** in a list\n");
                // a file that only an example in code names
                expect(read("parts/example.md")).toBe("#Example\n");
                expect(read("fine.md")).toBe(fs.readFileSync(path.join(getFixtureDir(fixtureName), "fine.md"), "utf8"));

            } finally {
                result.cleanup();
            }
        },
        timeout
    );

    it(
        "when LANGS.md links a folder with a space, `honkit migrate` changes it and then the books of the languages",
        async () => {
            const result = await runCommandInFixtureCopy("migrate", "markdown-migration-langs");
            try {
                expect(result.exitCode).toBe(0);
                const lines = getLines(result).filter((line) => !line.startsWith("info: parsing multilingual book"))
                    // the folder of a file is separated by "\\" on Windows
                    .map((line) => line.replace("English UK\\", "English UK/"));
                expect(lines).toEqual([
                    `info: LANGS.md:3 "[English](English UK/)" is not a link in CommonMark. Put the address in <...>: "[English](<English UK/>)"`,
                    // the French book is found first, and the English one after LANGS.md is changed
                    `info: README.md:1 "#Introduction" is not a heading in CommonMark. Add a space after "#": "# Introduction"`,
                    `info: English UK/README.md:1 "#Introduction" is not a heading in CommonMark. Add a space after "#": "# Introduction"`,
                    "info: >> 3 places changed.",
                    "info: See https://honkit.netlify.app/migrate-markdown.html"
                ]);
                const read = (fileName: string) => fs.readFileSync(path.join(result.outputDir, fileName), "utf8");
                expect(read("LANGS.md")).toContain("* [English](<English UK/>)");
                expect(read("English UK/README.md")).toBe("# Introduction\n");
                expect(read("fr/README.md")).toBe("# Introduction\n");
            } finally {
                result.cleanup();
            }
        },
        timeout
    );
});
