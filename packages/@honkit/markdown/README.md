# `@honkit/markdown`

Markdown parser for HonKit. It converts pages, `SUMMARY.md`, `GLOSSARY.md`, `LANGS.md` and `README.md`.

It uses [marked](https://github.com/markedjs/marked) with a few extensions that keep the behavior HonKit books rely on.

## Note

HonKit 7 uses `@honkit/markdown-legacy` (kramed) by default. This package becomes the default parser in HonKit 8.

marked is published as an ES module only. This package is CommonJS and loads it with `require()`,
so it needs a Node.js version that can `require()` an ES module (Node.js 22.12 or later).

## Syntax

- CommonMark, as marked implements it
- GitHub Flavored Markdown: tables, strikethrough, task lists and autolinks
- Heading ids: `# Title {#my-id}` writes `<h1 id="my-id">Title</h1>`
- Footnotes: `[^1]` and `[^1]: text`
- Template tags (`{% ... %}` and `{{ ... }}`) are kept as they are

## Compatibility with `@honkit/markdown-legacy`

The HTML is the same for the following points, because themes and plugins depend on them.

- The class name of a code block is `lang-xxx`
- The alignment of a table cell is written as `style="text-align:..."`
- Footnotes are written in the same HTML
- Code blocks and inline code are wrapped in `{% raw %}` before templates are rendered, in the same range:
  code blocks at the top level, and inline code directly in a paragraph or a heading at the top level

The known differences are the following.

- Task lists (`- [ ]`) are written as checkboxes. The legacy parser writes them as text.
- Text is read by the CommonMark rules. For example, `** text**` (a space inside the markers) is not an emphasis.
- A tab in a code block stays a tab. The legacy parser writes four spaces.

`e2e/markdown-compat/compare.mjs` in the HonKit repository counts the differences on real books.
