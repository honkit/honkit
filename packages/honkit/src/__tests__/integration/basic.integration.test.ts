import { buildFixture, expectOutputToMatchSnapshot } from "./__helpers__/integration";

describe("basic book", () => {
    it(
        "when the book is built as a website, the output matches the snapshot",
        async () => {
            const { outputDir, cleanup } = await buildFixture("basic");
            try {
                expectOutputToMatchSnapshot(outputDir, "basic");
            } finally {
                cleanup();
            }
        },
        60 * 1000
    );
});
