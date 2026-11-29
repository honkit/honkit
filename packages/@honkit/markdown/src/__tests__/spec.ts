import markdown from "../";

// The shared spec of @honkit/markdown-legacy defines one test for each case.
// The snapshot of this file can be compared with the snapshot of @honkit/markdown-legacy.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { describeMarkdownParser } = require("../../../markdown-legacy/spec");

describeMarkdownParser(markdown);
