import { buildFixture, expectOutputToMatchSnapshot } from "./__helpers__/integration";

describe("anchor links", () => {
    it(
        "when the book is built as a website, the output matches the snapshot",
        async () => {
            const { outputDir, cleanup } = await buildFixture("anchor-links");
            try {
                expectOutputToMatchSnapshot(outputDir, "anchor-links");
            } finally {
                cleanup();
            }
        },
        60 * 1000
    );
});
