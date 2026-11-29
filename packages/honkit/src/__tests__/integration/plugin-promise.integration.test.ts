import { buildFixture, expectOutputToMatchSnapshot } from "./__helpers__/integration";

/**
 * How HonKit handles promises with plugins.
 * - The order of hooks: HonKit waits for the hook of one plugin before it calls the hook of the next plugin,
 *   and passes the returned page to the next plugin.
 * - Blocks: `process` can return a string, a promise or a thenable, and `post()` callbacks run one at a time.
 * - The promises that HonKit returns to a plugin are native promises. The Q-style methods of GitBook
 *   (`fail`, `fin`, `spread`, `tap`, `thenResolve`, `progress`, `nodeify`) were removed in HonKit 8.
 *
 * plugin-promise.json has the records of the plugins of the fixture.
 */
describe("plugin promises", () => {
    it(
        "when plugins have async hooks and blocks and use the promises of HonKit, the records and the output match the snapshot",
        async () => {
            const { outputDir, cleanup } = await buildFixture("plugin-promise");
            try {
                expectOutputToMatchSnapshot(outputDir, "plugin-promise");
            } finally {
                cleanup();
            }
        },
        60 * 1000
    );

    // With --profile, HonKit generates the pages one by one and measures each hook.
    it(
        "when the book is built with --profile, the records and the output are the same",
        async () => {
            const { outputDir, cleanup } = await buildFixture("plugin-promise", {
                args: ["--profile"]
            });
            try {
                expectOutputToMatchSnapshot(outputDir, "plugin-promise");
            } finally {
                cleanup();
            }
        },
        60 * 1000
    );
});
