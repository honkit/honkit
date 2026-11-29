# Shared Markdown parser spec

This folder holds a test spec that any HonKit Markdown parser can run.
It locks the current output of `@honkit/markdown-legacy` (kramed), so that a new parser,
such as `@honkit/markdown`, can be checked against the same inputs.
It is not published: `package.json` publishes only `lib/`.

- `cases.js`: the inputs, grouped by syntax. Several cases come from the differences that
  `e2e/markdown-compat/compare.mjs` found in real books.
- `index.js`: `describeMarkdownParser(parser)` defines one test for each case.
  `parser` is an object created by `createParser()` of `@honkit/html`.

The spec covers:

- `parser.page(source).content`: block Markdown to HTML
- `parser.inline(source).content`: inline Markdown to HTML
- `parser.page.prepare(source)`: `{% raw %}` around code before templates are rendered
- `parser.summary`, `parser.glossary`, `parser.langs` and `parser.readme`: structures parsed through `@honkit/html`

## Run it against another parser

The test file needs the globals of vitest (`globals: true`).

```ts
// packages/@honkit/markdown/src/__tests__/spec.ts
const { describeMarkdownParser } = require("../../../markdown-legacy/spec");
import markdown from "../";

describeMarkdownParser(markdown);
```

Each test writes a snapshot with the source and the result. The test names are the same for every parser,
so the snapshot file of a parser can be compared with `__tests__/__snapshots__/spec.js.snap` of this package
to list the differences.

Do not update the snapshots of this package to follow another parser. They record the behavior of kramed.
