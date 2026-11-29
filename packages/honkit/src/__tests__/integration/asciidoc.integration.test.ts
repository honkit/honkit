import { buildFixture, expectOutputToMatchSnapshot } from "./__helpers__/integration";

describe("AsciiDoc book", () => {
    it(
        "when the book is built as a website, the output matches the snapshot",
        async () => {
            const { outputDir, cleanup } = await buildFixture("asciidoc");
            try {
                expectOutputToMatchSnapshot(outputDir, "asciidoc");
            } finally {
                cleanup();
            }
        },
        60 * 1000
    );
});
