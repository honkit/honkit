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

/** Build a book and return page.html, or undefined when the output does not have it. */
async function buildPage(files: Record<string, string>, format: string): Promise<string | undefined> {
    const result = await buildBook({ ...DEFAULT_FILES, ...files }, { args: ["--format", format, "--log=disabled"] });
    try {
        const pagePath = path.join(result.outputDir, "page.html");
        return fs.existsSync(pagePath) ? fs.readFileSync(pagePath, "utf8") : undefined;
    } finally {
        result.cleanup();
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
                    const html = await buildPage(input.files, format);
                    if (format === "json") {
                        continue;
                    }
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
