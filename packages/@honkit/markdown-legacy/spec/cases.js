// Inputs of the shared Markdown parser spec.
// Each case is [name, source]. The names become the snapshot keys, so keep them stable:
// renaming a case removes its snapshot and adds a new one.
// Several cases come from the differences that e2e/markdown-compat/compare.mjs found in real books.

/**
 * Block Markdown, converted with parser.page(source).content
 */
const blocks = {
    heading: [
        ["ATX levels", "# h1\n## h2\n### h3\n#### h4\n##### h5\n###### h6\n"],
        ["Setext", "Title\n=====\n\nSub\n---\n"],
        ["no id without {#id}", "# Hello World\n"],
        ["{#id} becomes the id", "# Hello {#custom-id}\n"],
        ["{#id} on a Setext heading", "Title {#setext-id}\n=====\n"],
        ["{#id} with Japanese text", "## 日本語の見出し {#japanese}\n"],
        ["closing hashes", "## Title ##\n"],
        ["no space after #", "#Title\n"],
        ["# in a list item becomes a heading", "- #1782 comment\n- text\n"]
    ],
    "fenced code": [
        ["with a language", "```js\nvar a = 1;\n```\n"],
        ["without a language", "```\nplain\n```\n"],
        ["with a language and attributes", '```js title="a.js"\nvar a = 1;\n```\n'],
        ["tilde fence", "~~~python\nprint(1)\n~~~\n"],
        ["tabs become four spaces", "```js\nif (a) {\n\treturn 1;\n}\n```\n"],
        ["lines of only spaces become empty", "```js\nvar a = 1;\n    \nvar b = 2;\n```\n"],
        ["blank line at the end", "```css\nh1 a {\n    color: #C25100;\n}\n\n```\n"],
        ["HTML is escaped", '```html\n<div class="a">&amp;</div>\n```\n'],
        ["template tags stay as text", '```\n{% include "a.md" %}\n{{ book.title }}\n```\n'],
        ["directly after a paragraph", "Text\n```js\nvar a = 1;\n```\n"]
    ],
    "indented code": [
        ["four spaces", "Text\n\n    var a = 1;\n    var b = 2;\n"],
        ["tab indent", "Text\n\n\tvar a = 1;\n\t\tnested();\n"],
        ["blank lines inside", "    line1\n\n\n    line2\n"]
    ],
    table: [
        ["alignment", "| left | center | right | none |\n|:--|:-:|--:|---|\n| 1 | 2 | 3 | 4 |\n"],
        ["without outer pipes", "a | b\n--- | ---\n1 | 2\n"],
        ["header only", "| a | b |\n|---|---|\n"],
        ["inline syntax in cells", "| code | link |\n|---|---|\n| `a|b` | [x](http://example.com) |\n"],
        ["escaped pipe", "| a |\n|---|\n| x \\| y |\n"],
        ["fewer cells than the header", "| a | b | c |\n|---|---|---|\n| 1 |\n"]
    ],
    footnote: [
        ["reference and definition", "Hello[^1] and [^note].\n\n[^1]: First *note*.\n[^note]: Second.\n"],
        ["reference without a definition", "Hello[^missing].\n"],
        ["definition only", "[^1]: Lonely note.\n"]
    ],
    "task list": [
        ["unchecked and checked", "- [ ] todo\n- [x] done\n- [X] done upper case\n"],
        ["nested", "- [ ] parent\n    - [x] child\n"],
        ["ordered", "1. [ ] first\n2. [x] second\n"]
    ],
    emphasis: [
        ["strong and em", "**strong** *em* __strong__ _em_\n"],
        ["strong em", "***both*** and **_mixed_**\n"],
        ["strikethrough", "~~del~~ and ~one tilde~\n"],
        ["Japanese: strong ending with 。 followed by text", "**強調。**テキスト\n"],
        ["Japanese: strong ending with ） followed by text", "これは**索引（index）**の作用。\n"],
        ["Japanese: em between Japanese text", "これは*middleware*には\n"],
        ["Japanese: underscore em between Japanese text", "Node.js以外においても_Rack_などHTTPサーバー\n"],
        ["space after the opening **", "** text** and ** text **\n"],
        ["empty strong", "幂运算符 (**)：\n"],
        ["intraword underscore", "snake_case_name and foo_bar_\n"],
        ["intraword asterisk", "foo*bar*baz\n"],
        ["escaped markers", "\\*not em\\* and \\_not em\\_\n"]
    ],
    link: [
        ["inline link", "[text](http://example.com)\n"],
        ["with a title", '[text](http://example.com "Title")\n'],
        ["relative .md link", "[next](./next.md#section)\n"],
        ["reference link", "[text][ref]\n\n[ref]: http://example.com\n"],
        ["parenthesis in the URL", "[Taxonomy](https://en.wikipedia.org/wiki/Taxonomy_(general)) is\n"],
        ["space in the URL with <>", "[a](<path with space.md>)\n"],
        ["percent-encoded and non-ASCII URL", "[a](a%20b.md) [b](日本語.md)\n"],
        ["image", '![alt text](img/a.png "title")\n'],
        ["image inside a link", "[![badge](https://img.shields.io/badge.svg)](https://example.com)\n"]
    ],
    autolink: [
        ["angle brackets", "<http://example.com>\n"],
        ["bare URL", "Visit http://example.com/path?a=1&b=2 now\n"],
        ["bare www", "Visit www.example.com now\n"],
        ["bare URL followed by punctuation", "See https://example.com.\n"],
        ["e-mail in angle brackets", "<foo@example.com>\n"],
        ["bare e-mail", "Contact foo@example.com for help\n"],
        ["bare e-mail before Japanese text", "連絡先はfoo@example.comまで\n"]
    ],
    "raw HTML": [
        ["block", "<div>\n*not markdown*\n</div>\n"],
        ["block followed by Markdown", '<div class="note">\n\n*markdown*\n\n</div>\n'],
        ["inline tags", "a<br>b <span>x</span> <kbd>Ctrl</kbd>\n"],
        ["comment", "<!-- comment -->\n\ntext <!-- inline -->\n"],
        ["HTML tag on its own line", "Text\n\n<br>\n\nMore\n"],
        ["unknown tag in text", "Create file under <lang>/chapter-<n>/ directory.\n"],
        ["details", "<details>\n<summary>More</summary>\n\nHidden **text**\n\n</details>\n"]
    ],
    list: [
        ["unordered", "- a\n- b\n- c\n"],
        ["ordered starting at 3", "3. a\n4. b\n"],
        ["loose", "- a\n\n- b\n"],
        ["nested", "- a\n    - b\n        - c\n- d\n"],
        ["nested with two spaces", "- a\n  - b\n"],
        ["with a fenced code block", "- item\n\n    ```js\n    var a = 1;\n    ```\n\n- next\n"],
        ["with an indented code block", "1. item\n\n        code\n\n2. next\n"],
        ["code block after an ordered list item", "1. Add notes\n```\nContribute to jsprimer\n```\n2. next\n"],
        ["image indented after a list item", "- **Edit:** text\n![Reset](a.png)\n- next\n"],
        ["paragraph after a nested list", "- a\n    - b\n\n    continued\n"],
        ["different markers", "- a\n* b\n+ c\n"]
    ],
    blockquote: [
        ["simple", "> quote\n"],
        ["lazy continuation", "> line one\nline two\n"],
        ["nested", "> a\n>> b\n"],
        ["with a list and code", "> - a\n> - b\n>\n> ```js\n> var a;\n> ```\n"],
        ["GitHub alert syntax", "> [!TIP]\n> For adding new documents\n"]
    ],
    "character references": [
        ["named, decimal and hex", "&copy; &#169; &#xA9; &nbsp;\n"],
        ["ampersand and angle brackets", "AT&T 1 < 2 > 0 & <\n"],
        ["quotes", "\"double\" 'single'\n"],
        ["unknown entity", "&unknown; &amp\n"],
        ["in a code span", "`&copy; <b>`\n"]
    ],
    "code span": [
        ["simple", "`code`\n"],
        ["spaces at the edges", "`  a  ` and ` b `\n"],
        ["backtick inside", "`` a ` b ``\n"],
        ["Japanese around", "これは`getState`です\n"]
    ],
    other: [
        ["hard line break with two spaces", "Line one.  \nLine two.\n"],
        ["hard line break with a backslash", "Line one.\\\nLine two.\n"],
        ["soft line break", "Line one.\nLine two.\n"],
        ["horizontal rules", "***\n\n---\n\n___\n"],
        ["math stays as text", "$$a_b$$ and $$x * y * z$$\n\n$$\nE = mc^2\n$$\n"],
        ["template tags in text", '{% include "a.md" %}\n\ntext {{ a.b }} and {% if x %}**b**{% endif %}\n'],
        ["empty", ""],
        ["CRLF line ends", "# Title\r\n\r\nText\r\nmore\r\n"],
        ["non-breaking space", "a b\n"]
    ]
};

/**
 * Inline Markdown, converted with parser.inline(source).content
 */
const inline = [
    ["strong", "Hello **World**"],
    ["em, code and link", "*em* `code` [link](a.md)"],
    ["Japanese strong", "**強調。**テキスト"],
    ["HTML is kept", "a <b>b</b> &amp; c"],
    ["block syntax stays inline", "# not a heading"],
    ["line break", "a  \nb"]
];

/**
 * Page sources, converted with parser.page.prepare(source)
 */
const prepare = [
    ["inline code", "Hello `world`"],
    ["inline code with spaces", "Hello `world test`"],
    ["triple backtick inline", "Hello ```world test```"],
    ["fenced code block", "Hello\n```js\nworld test\n```\n"],
    ["fenced code block with tabs", "Hello\n```\ntest\n\tworld\n\ttest\n```"],
    ["indented code block", "Hello\n\n\n\tworld\n\thello\n\n\ntest"],
    ["tilde fence", "~~~\n{{ a }}\n~~~\n"],
    ["code with template syntax", "```\n{% if a %}{{ b }}{% endif %}\n```\n"],
    ["inline code in a heading", "# Title `{{ a }}`\n"],
    ["inline code in a list item", "- item `{{ a }}`\n"],
    ["inline code in a blockquote", "> quote `{{ a }}`\n"],
    ["inline code in a table", "| a |\n|---|\n| `{{ b }}` |\n"],
    ["code block in a list item", "- item\n\n    ```\n    {{ a }}\n    ```\n"],
    ["existing raw around code", "{% raw %}\n```\n{{ a }}\n```\n{% endraw %}\n"],
    ["existing raw around inline code", "Hello {% raw %}`{{ a }}`{% endraw %} world"],
    ["code after existing raw ends", "{% raw %}`a`{% endraw %}\n\n```\n{{ b }}\n```\n"],
    ["nested raw", "{% raw %}{% raw %}`a`{% endraw %}`b`{% endraw %}`c`"],
    ["template tags in a paragraph", 'Text {% include "a.md" %} and {{ book.title }}\n'],
    ["template tags in a heading", "# {{ page.title }} {% if a %}x{% endif %}\n"],
    ["template block around code", "{% if a %}\n```\n{{ b }}\n```\n{% endif %}\n"],
    ["CRLF and non-breaking space", "Hello\r\n```\r\na b\r\n```\r\n"],
    ["no code", "# Title\n\nText **strong**\n"]
];

/**
 * SUMMARY.md sources, parsed with parser.summary(source)
 */
const summary = [
    [
        "chapters and articles",
        "# Summary\n\n* [Intro](README.md)\n* [Chapter 1](ch1/README.md)\n    * [Article](ch1/a.md)\n"
    ],
    ["parts with headings", "# Summary\n\n### Part I\n\n* [A](a.md)\n\n### Part II\n\n* [B](b.md)\n"],
    ["parts with horizontal rules", "* [A](a.md)\n\n---\n\n* [B](b.md)\n"],
    ["entry without a link", "* [A](a.md)\n* Not a link\n    * [B](b.md)\n"],
    ["anchor and external links", "* [A](a.md#section)\n* [Site](https://example.com)\n"],
    ["markup in titles", "* [**Bold** `code`](a.md)\n* [日本語](ja.md)\n"],
    [
        "space in the path",
        "* [Raw space](path with space.md)\n* [Brackets](<path with space.md>)\n* [Encoded](path%20with%20space.md)\n"
    ],
    ["ordered list", "1. [A](a.md)\n2. [B](b.md)\n"],
    ["empty", ""]
];

/**
 * GLOSSARY.md sources, parsed with parser.glossary(source)
 */
const glossary = [
    [
        "entries",
        "# Glossary\n\n## Word\nDefinition of the word.\n\n## Other word\nDefinition with **markup** and [a link](http://example.com).\n"
    ],
    ["entry with several paragraphs", "## Term\n\nFirst paragraph.\n\nSecond paragraph.\n"],
    [
        "entry with a link in the name",
        "## [Taxonomy](https://en.wikipedia.org/wiki/Taxonomy)\n\nThe practice of classification.\n"
    ],
    ["empty", ""]
];

/**
 * LANGS.md sources, parsed with parser.langs(source)
 */
const langs = [
    ["languages", "# Languages\n\n* [English](en/)\n* [日本語](ja/)\n"],
    ["without trailing slash", "* [English](en)\n* [French](fr/README.md)\n"],
    ["empty", ""]
];

/**
 * README.md sources, parsed with parser.readme(source)
 */
const readme = [
    ["title and description", "# My Book\n\nThis is the description.\n\nMore text.\n"],
    ["description with markup", "# Book\n\nText with **strong** and [link](a.md).\n"],
    ["no heading", "Only a paragraph.\n"],
    ["heading with an id", "# Book {#book}\n\nDescription.\n"],
    ["second-level heading first", "## Section\n\nText.\n"]
];

module.exports = {
    blocks,
    inline,
    prepare,
    summary,
    glossary,
    langs,
    readme
};
