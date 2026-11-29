# Markdown parser comparison

`compare.mjs` measures how the HTML of a Markdown parser candidate differs from the HTML of the current parser
(`@honkit/markdown-legacy`, which uses kramed). It is a measuring tool for replacing the Markdown parser.
It does not change the output of HonKit and it is not part of the test suite.

There are two candidates (`--candidate`):

- `marked` (default): [marked](https://github.com/markedjs/marked) with GitHub Flavored Markdown and no extension.
  It shows what an implementation has to cover.
- `honkit`: `@honkit/markdown`, the implementation that replaces kramed. Run `pnpm run build` first.

```bash
# from the repository root, after `pnpm install`
# compare the Markdown files under docs/
node e2e/markdown-compat/compare.mjs docs
# compare the books cloned by e2e/real-world/run.mjs
node e2e/markdown-compat/compare.mjs --real-world
# count the CommonMark spec examples that each parser passes
node e2e/markdown-compat/compare.mjs --spec
# compare @honkit/markdown instead of plain marked
node e2e/markdown-compat/compare.mjs --real-world --candidate honkit
# also write the result as Markdown
node e2e/markdown-compat/compare.mjs --real-world --report report.md
```

## How to read the result

Each Markdown file is converted by both parsers, after its front matter is removed.

- **Identical**: both parsers write the same HTML.
- **Explained**: the HTML differs only by known kinds of difference, such as the class name of code blocks.
  The table "Files by kind of known difference" counts the files for each kind.
- **Unexplained**: the HTML still differs after every known kind is removed.
  The first differing part of some files is printed (`--samples <number per book>`).

A kind is a small function in `compare.mjs` that removes one difference from both HTML strings.
When an unexplained difference turns out to be a new kind, add it to `kinds` so that it is counted.

## Limits

- The files are converted as they are. HonKit renders templates (`{% ... %}`, `{{ ... }}`) before it converts
  Markdown, so files that use templates can differ here for reasons that do not appear in a real build.
- The counts are per file. One file can have several kinds of difference.
- The CommonMark count compares HTML after removing whitespace differences, so it can differ slightly from
  the numbers that each parser publishes.
