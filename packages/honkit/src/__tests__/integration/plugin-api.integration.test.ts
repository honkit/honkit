import { buildFixture, expectOutputToMatchSnapshot } from "./__helpers__/integration";

describe("plugin API", () => {
    it(
        "when a plugin has hooks, a block and a filter, the values that it receives match the snapshot",
        async () => {
            const { outputDir, cleanup } = await buildFixture("plugin-api", {
                // The plugin reads deprecated properties to record them. Do not print their warnings.
                args: ["--log=error"]
            });
            try {
                // plugin-api.json has the values that the plugin of the fixture recorded
                expectOutputToMatchSnapshot(outputDir, "plugin-api");
            } finally {
                cleanup();
            }
        },
        60 * 1000
    );
});
