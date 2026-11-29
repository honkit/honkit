import fs from "fs";
import path from "path";
import legacy from "@honkit/markdown-legacy";
import markdown from "../";

const fixture = (name: string) => fs.readFileSync(path.join(__dirname, "fixtures", name), "utf8");

// Both implementations put the raw markers around the same code.
// They differ only in whether the line ends after the code are inside or outside the markers.
const withMarkersNextToCode = (prepared: string) =>
    prepared.replace(/(\s*)\{% endraw %\}(\s*)/g, "{% endraw %}$1$2").replace(/(\s*)\{% raw %\}(\s*)/g, "$1$2{% raw %}");

// Spaces and line ends between tags do not change what a browser shows.
const withoutSpaceBetweenTags = (html: string) => html.replace(/>\s+</g, "><").trim();

describe("compatibility with @honkit/markdown-legacy", () => {
    it.each(["PAGE.md", "conrefs.md", "README.md"])("page.prepare escapes the same code in %s", (name) => {
        const source = fixture(name);
        expect(withMarkersNextToCode(markdown.page.prepare(source))).toBe(
            withMarkersNextToCode(legacy.page.prepare(source))
        );
    });

    it.each([
        ["code block with a language", "```js\nvar a = 1;\n```\n"],
        ["indented code block", "    var a = 1;\n"],
        ["heading with an id", "# Title {#my-id}\n\n## Plain\n"],
        ["table with alignment", "| a | b | c |\n|:--|:-:|--:|\n| 1 | 2 | 3 |\n"],
        ["footnote", "Hello[^1] and [^note].\n\n[^1]: First *note*.\n[^note]: Second.\n"],
        ["heading with an id that looks like Markdown", "# Intro {#_intro_}\n\n## A *b* {#x-y} ##\n"],
        ["footnote followed by other blocks", "x[^1]\n\n[^1]: a\ncontinued\n# H\n"],
        ["footnote that uses a link definition below it", "x[^1] [l]\n\n[^1]: a [l]\n[l]: http://example.com\n"],
        ["strikethrough and URL", "~~del~~ http://example.com\n"],
        ["raw HTML", "a<br>b <span>x</span>\n\n<div>\n*x*\n</div>\n"],
        ["math is not processed", "$$a_b$$ and $$x$$\n"],
        ["template tags", '{% include "a.md" %}\n\ntext {{ a.b }} and {% if x %}**b**{% endif %}\n'],
        ["hard line break", "Line one.  \nLine two.\n"]
    ])("page writes the same HTML: %s", (_name, source) => {
        const decodeQuotes = (html: string) => html.replace(/&quot;/g, '"').replace(/ (<\/h\d>)/g, "$1");
        expect(decodeQuotes(withoutSpaceBetweenTags(markdown.page(source).content))).toBe(
            decodeQuotes(withoutSpaceBetweenTags(legacy.page(source).content))
        );
    });

    it("writes task lists as checkboxes, which @honkit/markdown-legacy writes as text", () => {
        expect(markdown.page("- [ ] a\n- [x] b\n").content).toMatchInlineSnapshot(`
          "<ul>
          <li><input disabled="" type="checkbox"> a</li>
          <li><input checked="" disabled="" type="checkbox"> b</li>
          </ul>
          "
        `);
        expect(legacy.page("- [ ] a\n- [x] b\n").content).toMatchInlineSnapshot(`
          "<ul>
          <li>[ ] a</li>
          <li>[x] b</li>
          </ul>
          "
        `);
    });
});
