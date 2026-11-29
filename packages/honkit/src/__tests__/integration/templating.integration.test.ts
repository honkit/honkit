import { buildFixture, expectOutputToMatchSnapshot } from "./__helpers__/integration";
import type { MockInstance } from "vitest";

describe("templating", () => {
    it(
        "when pages use include, extends, variables and raw, and the book overrides a theme layout, the output matches the snapshot",
        async () => {
            const { outputDir, cleanup } = await buildFixture("templating");
            try {
                expectOutputToMatchSnapshot(outputDir, "templating");
            } finally {
                cleanup();
            }
        },
        60 * 1000
    );

    describe("when a page has a template error", () => {
        // The template engine prints its whole state when a page fails to render.
        // Keep the test output small; the error itself is checked by the rejection.
        let logSpy: MockInstance<typeof console.log>;
        let errorSpy: MockInstance<typeof console.error>;
        beforeEach(() => {
            logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
            errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
        });
        afterEach(() => {
            logSpy.mockRestore();
            errorSpy.mockRestore();
        });

        it(
            "and a tag is not closed, the build fails with the file and the reason",
            async () => {
                const build = buildFixture("templating-errors/unclosed-tag");
                await expect(build).rejects.toThrow(/broken\.md/);
                await expect(build).rejects.toThrow(/expected elif, else, or endif, got end of file/);
            },
            60 * 1000
        );

        it(
            "and an included file does not exist, the build fails with the missing file",
            async () => {
                const build = buildFixture("templating-errors/missing-include");
                await expect(build).rejects.toThrow(/broken\.md/);
                await expect(build).rejects.toThrow(/ENOENT: no such file or directory, open '.*not-found\.md'/);
            },
            60 * 1000
        );
    });
});
