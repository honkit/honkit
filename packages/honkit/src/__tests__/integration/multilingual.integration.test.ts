import { buildFixture, expectOutputToMatchSnapshot } from "./__helpers__/integration";

describe("multilingual book", () => {
    it(
        "when the book is built as a website, the output matches the snapshot",
        async () => {
            const { outputDir, cleanup } = await buildFixture("multilingual");
            try {
                expectOutputToMatchSnapshot(outputDir, "multilingual");
            } finally {
                cleanup();
            }
        },
        60 * 1000
    );
});
