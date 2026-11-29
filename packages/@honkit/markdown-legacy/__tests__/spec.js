// Locks the current output of @honkit/markdown-legacy (kramed) with the shared parser spec.
// The same spec can run against another parser, such as @honkit/markdown, to compare outputs.
const { describeMarkdownParser } = require("../spec");

describeMarkdownParser(require("../"));
