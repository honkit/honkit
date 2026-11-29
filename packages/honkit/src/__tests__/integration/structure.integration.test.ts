import { buildFixture, expectOutputToMatchSnapshot } from "./__helpers__/integration";

describe("book structure", () => {
    it(
        "when structure.readme and structure.summary are changed, .bookignore is used, and paths have Japanese and spaces, the output matches the snapshot",
        async () => {
            const { outputDir, cleanup } = await buildFixture("structure");
            try {
                expectOutputToMatchSnapshot(outputDir, "structure");
            } finally {
                cleanup();
            }
        },
        60 * 1000
    );

    it(
        "when root points to a sub folder, only the content of the folder is in the output",
        async () => {
            const { outputDir, cleanup } = await buildFixture("structure-root");
            try {
                expectOutputToMatchSnapshot(outputDir, "structure-root");
            } finally {
                cleanup();
            }
        },
        60 * 1000
    );
});
