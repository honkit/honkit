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
- The address of a link or an image is written as it is in the source. `[a](日本語.md)` writes `href="日本語.md"`
- A link whose address has spaces is read: `[a](path with space.md)`
- A strong emphasis with punctuation inside and a letter outside is read: `**強調。**テキスト`.
  CommonMark does not read it, and text without spaces between words (such as Japanese) hits this often
- Only `~~text~~` is a strikethrough. `~text~` stays as text

The known differences are the following. They follow CommonMark and GitHub Flavored Markdown.

Inline

- Task lists (`- [ ]`) are written as checkboxes. The legacy parser writes them as text.
- A bare e-mail address and a bare `www.` address become links.
- `_` inside a word is not an emphasis: `snake_case_name` and `日本語_Rack_日本語` stay as text.
- A space inside the markers is not an emphasis: `** text**`.
- `***both***` is written as `<em><strong>`, not `<strong><em>`.
- Inline code keeps its spaces except one on each side. The legacy parser removes them all.
- A parenthesis in the address of a link is read: `[a](https://example.com/a_(b))`.
- Numeric character references are written as the character: `&#169;` becomes `©`.
- A backslash at the end of a line is a line break.
- `*` and `_` in math (`$$x * y * z$$`) are read as Markdown in fewer cases.

Block

- A heading needs a space after `#`. `#Title` is a paragraph.
- `- #1782` in a list item is text, not a heading.
- A different list marker (`-`, `*`, `+`) or a code block at the left edge ends the list.
- An ordered list that does not start at 1 has the `start` attribute.
- A fenced code block in a list item loses the indentation of the list item.
- A fenced code block can have text after the language: ` ```js title="a.js" `. The class name is `lang-js`.
- A tab in a code block stays a tab. The legacy parser writes four spaces.
- An HTML tag on its own line is not wrapped in `<p>`.
- Markdown after an empty line inside an HTML block (such as `<details>`) is read as Markdown.
- Tables: `\|` is a `|` in a cell, a short row is filled with empty cells, a long row is cut to the header,
  and a table without rows has no `<tbody>`.

`packages/@honkit/markdown-legacy/spec` holds the cases, and the snapshots of both packages show the HTML of each one.
`e2e/markdown-compat/compare.mjs` in the HonKit repository counts the differences on real books.
