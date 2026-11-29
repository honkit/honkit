import { buildFixture, expectOutputToMatchSnapshot } from "./__helpers__/integration";

describe("glossary book", () => {
    it(
        "when the book is built as a website, the output matches the snapshot",
        async () => {
            const { outputDir, cleanup } = await buildFixture("glossary");
            try {
                expectOutputToMatchSnapshot(outputDir, "glossary");
            } finally {
                cleanup();
            }
        },
        60 * 1000
    );
});
