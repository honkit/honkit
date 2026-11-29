import { getErrorSummary, listOutputFiles, runBuildCommand } from "./__helpers__/cli";

/**
 * What users see when a build fails: the exit code, the message, and no output directory.
 */
describe("failures", () => {
    const timeout = 60 * 1000;

    it(
        "when a plugin in book.json is not installed, the build fails with the plugin name",
        async () => {
            const result = await runBuildCommand("failures/missing-plugin");
            try {
                expect(result.exitCode).toBe(1);
                expect(getErrorSummary(result, "failures/missing-plugin")).toBe(
                    `ReferenceError: Failed to load HonKit's plugin module: "honkit-plugin-does-not-exist" is not found.`
                );
                expect(listOutputFiles(result.outputDir)).toEqual([]);
            } finally {
                result.cleanup();
            }
        },
        timeout
    );

    it(
        "when book.json is not valid JSON, the build fails with the path of book.json",
        async () => {
            const result = await runBuildCommand("failures/broken-book-json");
            try {
                expect(result.exitCode).toBe(1);
                // The rest of the message comes from JSON.parse of Node.js, and it differs between Node.js versions
                expect(getErrorSummary(result, "failures/broken-book-json")).toMatch(
                    /^SyntaxError: <fixture>\/book\.json: /
                );
                expect(listOutputFiles(result.outputDir)).toEqual([]);
            } finally {
                result.cleanup();
            }
        },
        timeout
    );

    it(
        "when book.json does not match the config schema, the build fails with the invalid property",
        async () => {
            const result = await runBuildCommand("failures/invalid-config");
            try {
                expect(result.exitCode).toBe(1);
                expect(getErrorSummary(result, "failures/invalid-config")).toBe(
                    "Error [ConfigurationError]: Error with book's configuration: config.title is not of a type(s) string"
                );
                expect(listOutputFiles(result.outputDir)).toEqual([]);
            } finally {
                result.cleanup();
            }
        },
        timeout
    );

    it(
        "when --format has an unknown value, the build fails with the value",
        async () => {
            const result = await runBuildCommand("basic", ["--format", "pdf"]);
            try {
                expect(result.exitCode).toBe(1);
                expect(getErrorSummary(result, "basic")).toBe(
                    "AssertionError [ERR_ASSERTION]: Invalid value pdf for format"
                );
                expect(listOutputFiles(result.outputDir)).toEqual([]);
            } finally {
                result.cleanup();
            }
        },
        timeout
    );

    it(
        "when the book directory does not exist, the build fails with ENOENT",
        async () => {
            const result = await runBuildCommand("failures/does-not-exist");
            try {
                expect(result.exitCode).toBe(1);
                expect(getErrorSummary(result, "failures/does-not-exist")).toMatch(
                    /^\[Error: ENOENT: no such file or directory, scandir '<fixture>'\]/
                );
                expect(listOutputFiles(result.outputDir)).toEqual([]);
            } finally {
                result.cleanup();
            }
        },
        timeout
    );

    // This is not a failure: a page that is listed in SUMMARY.md but does not exist is skipped
    it(
        "when SUMMARY.md links to a missing page, the build succeeds without the page",
        async () => {
            const result = await runBuildCommand("failures/missing-page");
            try {
                expect(result.exitCode).toBe(0);
                expect(result.stderr).toBe("");
                const files = listOutputFiles(result.outputDir);
                expect(files).toContain("index.html");
                expect(files).not.toContain("missing.html");
            } finally {
                result.cleanup();
            }
        },
        timeout
    );
});
