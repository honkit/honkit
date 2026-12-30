import fs from "fs";
import path from "path";
import fc from "fast-check";
import { hostileInputs } from "./__fixtures__/hostile-inputs";
import { randomBook } from "./__helpers__/randomBook";
import { buildBook } from "./__helpers__/integration";

const FORMATS = ["website", "ebook", "json"];

const DEFAULT_FILES = {
    "README.md": "# Readme\n",
    "SUMMARY.md": "* [Readme](README.md)\n* [Page](page.md)\n",
    "page.md": "Page\n"
};

type BuiltPage = {
    /** The HTML of the page. Undefined when the output does not have it. */
    html: string | undefined;
};

async function buildPage(bookFiles: Record<string, string>, format: string): Promise<BuiltPage> {
    const files = { ...DEFAULT_FILES, ...bookFiles };
    const result = await buildBook(files, { args: ["--format", format, "--log=disabled"] });
    try {
        expectNothingOutsideOfOutput(result.outputDir, files);
        const pagePath = path.join(result.outputDir, format === "json" ? "page.json" : "page.html");
        if (!fs.existsSync(pagePath)) {
            return { html: undefined };
        }
        const content = fs.readFileSync(pagePath, "utf8");
        return { html: format === "json" ? JSON.parse(content).page.content : content };
    } finally {
        result.cleanup();
    }
}

/** A page of the book must not be written outside of the output directory, where it can replace a file of the author. */
function expectNothingOutsideOfOutput(outputDir: string, files: Record<string, string>) {
    const tmpDir = path.dirname(outputDir);
    const actual = fs
        .readdirSync(tmpDir, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => path.join(entry.parentPath, entry.name))
        .filter((filePath) => !filePath.startsWith(outputDir + path.sep));
    const expected = Object.keys(files).map((filePath) => path.join(tmpDir, "book", filePath));
    expect(actual.sort()).toEqual(expected.sort());
    for (const [filePath, content] of Object.entries(files)) {
        expect(fs.readFileSync(path.join(tmpDir, "book", filePath), "utf8")).toBe(Buffer.from(content).toString());
    }
}

describe("hostile inputs", () => {
    // A failed build prints the page and the whole template context
    beforeEach(() => {
        vi.spyOn(console, "log").mockImplementation(() => {});
        vi.spyOn(console, "error").mockImplementation(() => {});
    });
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it("the names of the entries are unique", () => {
        const names = Object.values(hostileInputs).flatMap((inputs) => inputs.map((input) => input.name));
        expect(names.filter((name, index) => names.indexOf(name) !== index)).toEqual([]);
    });

    // Every case is an entry of __fixtures__/hostile-inputs.ts
    describe.each(Object.entries(hostileInputs))("%s", (_, inputs) => {
        it.each(inputs.map((input) => [input.name, input.result, input] as const))(
            "%s: %s",
            async (_name, _result, input) => {
                for (const format of FORMATS) {
                    if (input.result === "fails") {
                        await expect(buildPage(input.files, format), format).rejects.toThrow(input.message);
                        continue;
                    }
                    const { html } = await buildPage(input.files, format);
                    expect(html === undefined, `${format}: the output has no page`).toBe(input.withoutPage ?? false);
                    for (const expected of input.contains ?? []) {
                        expect(html, format).toContain(expected);
                    }
                    for (const unexpected of input.notContains ?? []) {
                        expect(html, format).not.toContain(unexpected);
                    }
                }
            },
            60 * 1000
        );
    });

    // Books that nobody wrote: the pages, the summary and the glossary are put together from hostile parts.
    // The seed is fixed, so that a pull request does not fail because of a bug that it did not add.
    // To look for new bugs, use another seed and more books (see README.md).
    const runs = Number(process.env.HOSTILE_INPUTS_RUNS ?? 40);
    const seed = process.env.HOSTILE_INPUTS_SEED === "random" ? undefined : Number(process.env.HOSTILE_INPUTS_SEED ?? 1);
    it(
        "a random book without template syntax builds",
        async () => {
            await fc.assert(
                fc.asyncProperty(randomBook, async (files) => {
                    for (const format of FORMATS) {
                        await buildPage(files, format);
                    }
                }),
                { numRuns: runs, ...(seed === undefined ? {} : { seed }) }
            );
        },
        Math.max(120, runs) * 1000
    );
});
