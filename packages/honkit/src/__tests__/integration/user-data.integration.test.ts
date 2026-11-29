import { buildFixture, expectOutputToMatchSnapshot } from "./__helpers__/integration";

// The book config and the front matter are user data.
// HonKit converts them to Immutable.js collections, so these tests check that the conversion keeps their shape.
describe("user data in book.json and front matter", () => {
    it(
        "when a language book overrides inherited variables and a page has `constructor` and `length` in front matter, the website output matches the snapshot",
        async () => {
            const { outputDir, cleanup } = await buildFixture("user-data");
            try {
                // ja/index.html: `labels` (an object in the root book.json) is replaced by the array of ja/book.json,
                // and `steps` is merged by index: ["インストール", "Build"]
                // front-matter.html: `length` is kept as a page attribute (the page is not an array)
                expectOutputToMatchSnapshot(outputDir, "user-data");
            } finally {
                cleanup();
            }
        },
        60 * 1000
    );

    it(
        "when the book is built with --format json, a page with `constructor` and `length` in front matter keeps its content",
        async () => {
            const { outputDir, cleanup } = await buildFixture("user-data", { args: ["--format", "json"] });
            try {
                // Immutable.js drops the `constructor` key when it converts the attributes to an object
                // (a guard against prototype pollution), so the page has `length` but not `constructor`.
                // With Immutable.js v3, this front matter stopped the build with "toJS is not a function".
                expectOutputToMatchSnapshot(outputDir, "user-data-json");
            } finally {
                cleanup();
            }
        },
        60 * 1000
    );
});
