import { buildFixture, expectOutputToMatchSnapshot } from "./__helpers__/integration";

describe("HonKit documentation book", () => {
    it(
        "when the book is built as a website, the output matches the snapshot",
        async () => {
            const { outputDir, cleanup } = await buildFixture("honkit-docs");
            try {
                // The search index of this book is about 1 MB. The basic fixture covers its content
                expectOutputToMatchSnapshot(outputDir, "honkit-docs", { ignoreContentOf: ["search_index.json"] });
            } finally {
                cleanup();
            }
        },
        60 * 1000
    );
});
