import {
    applyMarkdownMigration,
    findMarkdownMigrationIssues,
    formatMarkdownMigrationIssue
} from "../markdownMigration";

const find = (source: string) =>
    findMarkdownMigrationIssues(source).map(({ kind, line, text, replacement }) => ({
        kind,
        line,
        text,
        replacement
    }));
const fix = (source: string) => applyMarkdownMigration(source, findMarkdownMigrationIssues(source));

describe("findMarkdownMigrationIssues", () => {
    describe("heading without a space after #", () => {
        it("reports each level", () => {
            expect(find("#One\n\n######Six\n")).toEqual([
                { kind: "heading", line: 1, text: "#One", replacement: "# One" },
                { kind: "heading", line: 3, text: "######Six", replacement: "###### Six" }
            ]);
        });

        it("adds a space before closing #", () => {
            expect(fix("##Title##\n")).toBe("## Title ##\n");
            expect(fix("##Title ##\n")).toBe("## Title ##\n");
        });

        it("keeps the indentation and the line ending", () => {
            expect(fix("  #Title\r\ntext\r\n")).toBe("  # Title\r\ntext\r\n");
        });

        it("does not report a heading that CommonMark reads", () => {
            expect(find("# Title\n\n##\n\n#\tTab\n\n##　全角空白\n\nText #hashtag\n")).toEqual([]);
        });

        it("does not report more than six #", () => {
            expect(find("#######Seven\n")).toEqual([]);
        });

        it("does not report # in a list item", () => {
            expect(find("- #1782 is an issue\n")).toEqual([]);
        });
    });

    describe("link whose address has spaces", () => {
        it("reports a link and an image", () => {
            expect(find("See [a](my page.md) and ![b](my image.png).\n")).toEqual([
                { kind: "link", line: 1, text: "[a](my page.md)", replacement: "[a](<my page.md>)" },
                { kind: "link", line: 1, text: "![b](my image.png)", replacement: "![b](<my image.png>)" }
            ]);
        });

        it("reports a nested item of SUMMARY.md", () => {
            expect(fix("* [A](a.md)\n    * [B](part one/b.md)\n")).toBe("* [A](a.md)\n    * [B](<part one/b.md>)\n");
        });

        it("keeps the spaces around the address", () => {
            expect(fix("[a]( my page.md )\n")).toBe("[a]( <my page.md> )\n");
        });

        it("does not report an address that CommonMark reads", () => {
            expect(
                find('[a](<my page.md>) [b](my%20page.md) [c](page.md "title") [d](page.md \'title\') [e](page.md  )\n')
            ).toEqual([]);
        });

        it("does not report inline code and template tags", () => {
            expect(find("`[a](my page.md)` and [b](https://example.com/{{ book.version }}/page)\n")).toEqual([]);
            expect(find('{% include "my file.md" %} [c]({{ "a b" }})\n')).toEqual([]);
        });

        it("reports a link in a heading without a space once, with both changes", () => {
            expect(find("#See [a](my page.md)\n")).toEqual([
                { kind: "heading", line: 1, text: "#See [a](my page.md)", replacement: "# See [a](<my page.md>)" }
            ]);
        });
    });

    describe("places that are not read as Markdown", () => {
        it("skips fenced code blocks", () => {
            expect(find("```\n#include\n[a](b c)\n```\n\n~~~js\n#x\n~~~\n")).toEqual([]);
        });

        it("skips a fenced code block that is closed by a longer fence only", () => {
            expect(find("````\n```\n#x\n```\n#y\n````\n#Title\n")).toEqual([
                { kind: "heading", line: 7, text: "#Title", replacement: "# Title" }
            ]);
        });

        it("skips a fenced code block in a list item", () => {
            const title = { kind: "heading", text: "#Title", replacement: "# Title" };
            // The code has an empty line: without it, the fences are read as inline code over several lines.
            expect(find("1. Item\n\n    ```c\n    int a;\n\n    a = a * 2 * 3;\n    ```\n\n#Title\n")).toEqual([
                { ...title, line: 9 }
            ]);
            expect(find("- Item\n\n\t```cpp\n\tint a;\n\n\tauto f = [](int i) {};\n\t```\n\n#Title\n")).toEqual([
                { ...title, line: 9 }
            ]);
            // in an item of an inner list, and in the outer item after the inner list
            expect(
                find("- A\n    - B\n\n        ```c\n        int a;\n\n        a = a * 2 * 3;\n        ```\n\n#Title\n")
            ).toEqual([{ ...title, line: 10 }]);
            expect(find("1. A\n    - B\n\n    ```c\n    int a;\n\n    a = a * 2 * 3;\n    ```\n\n#Title\n")).toEqual([
                { ...title, line: 10 }
            ]);
            // on the line of the marker
            expect(find("- ```c\n  int a;\n\n  #include\n  ```\n\n#Title\n")).toEqual([{ ...title, line: 7 }]);
        });

        it("does not read a fence with 4 more spaces than the text of its list item as the end of the code", () => {
            expect(find("- Item\n\n  ```md\n  a\n\n      ```\n\n  ** b **\n  ```\n")).toEqual([]);
        });

        it("reads three backticks around text on one line as inline code", () => {
            expect(find("```npm start```\n\n#Title\n\n```c\n#include\n```\n")).toEqual([
                { kind: "heading", line: 3, text: "#Title", replacement: "# Title" }
            ]);
        });

        it("ends a fenced code block at a line with the fence only", () => {
            expect(find("```md\n```js\n#x\n```\n#Title\n")).toEqual([
                { kind: "heading", line: 5, text: "#Title", replacement: "# Title" }
            ]);
        });

        it("skips indented code blocks, but not the lines of a list", () => {
            expect(find("Text\n\n    #include\n    [a](b c)\n\nText\n")).toEqual([]);
            expect(find("- item\n\n    [a](b c.md)\n")).toEqual([
                { kind: "link", line: 3, text: "[a](b c.md)", replacement: "[a](<b c.md>)" }
            ]);
        });

        it("skips the front matter and HTML comments", () => {
            expect(find("---\ntitle: x\n#comment\n---\n\n<!--\n#Hidden\n-->\n\n#Shown\n")).toEqual([
                { kind: "heading", line: 10, text: "#Shown", replacement: "# Shown" }
            ]);
            expect(find("<!--\n```\n#Hidden\n``` -->\n\n#Shown\n")).toEqual([
                { kind: "heading", line: 6, text: "#Shown", replacement: "# Shown" }
            ]);
        });
    });
});

describe("applyMarkdownMigration", () => {
    it("changes every place, and the result has no place left", () => {
        const source = "#Title\n\n[a](x y.md) and [b](z w.md)\n\n##More##\n";
        const fixed = fix(source);
        expect(fixed).toBe("# Title\n\n[a](<x y.md>) and [b](<z w.md>)\n\n## More ##\n");
        expect(find(fixed)).toEqual([]);
    });

    it("returns the source as it is when there is no place", () => {
        const source = "# Title\n\nText\n";
        expect(fix(source)).toBe(source);
    });

    describe("text that is not read as Markdown", () => {
        it("changes the link of a heading and not the same text in inline code", () => {
            expect(fix("#Usage: `[a](my page.md)` or [a](my page.md)\n")).toBe(
                "# Usage: `[a](my page.md)` or [a](<my page.md>)\n"
            );
        });

        it("does not report indented code in a list item", () => {
            expect(find("- Example\n\n      [a](my page.md)\n")).toEqual([]);
            expect(find("1. Example\n\n       #Title\n")).toEqual([]);
        });

        it("reports a paragraph that continues a list item", () => {
            expect(fix("- Example\n\n  [a](my page.md)\n")).toBe("- Example\n\n  [a](<my page.md>)\n");
            expect(fix("* [A](a.md)\n\n    * [B](part one/b.md)\n")).toBe(
                "* [A](a.md)\n\n    * [B](<part one/b.md>)\n"
            );
        });

        it("does not report inline code over several lines", () => {
            expect(find("`Example:\n[a](my page.md)`\n")).toEqual([]);
        });

        it("ends inline code at an empty line", () => {
            expect(find("a ` b\n\n[a](my page.md) ` c\n")).toEqual([
                { kind: "link", line: 3, text: "[a](my page.md)", replacement: "[a](<my page.md>)" }
            ]);
        });

        it("does not pair a backtick of a heading with inline code of the next line", () => {
            expect(find("# Backtick (`)\n`[a](my page.md)`\n")).toEqual([]);
        });

        it("reports a link between two fenced code blocks", () => {
            expect(fix("```\na\n\nb\n```\n[a](my page.md)\n```\nc\n```\n")).toBe(
                "```\na\n\nb\n```\n[a](<my page.md>)\n```\nc\n```\n"
            );
        });

        it("reports a link between template delimiters in inline code", () => {
            expect(fix("Use `{{` and [a](my page.md) before `}}`.\n")).toBe(
                "Use `{{` and [a](<my page.md>) before `}}`.\n"
            );
        });

        it("reads the text column of a list item with several spaces after the marker", () => {
            expect(fix("-   Example\n\n      [a](my page.md)\n")).toBe("-   Example\n\n      [a](<my page.md>)\n");
            expect(find("-   Example\n\n        [a](my page.md)\n")).toEqual([]);
        });

        it("does not report a template tag over several lines", () => {
            expect(find('{% set x = [\n"[a](my page.md)",\n"#Title"\n] %}\n')).toEqual([]);
            expect(find('{{ "\n#Title [a](b c.md)" }}\n')).toEqual([]);
        });
    });

    describe("backtick in a code tag", () => {
        it("reports it when the block has another backtick", () => {
            expect(find("A <code>`</code> starts it.\nUse `\\n` for a line break.\n")).toEqual([
                { kind: "code", line: 1, text: "<code>`</code>", replacement: "`` ` ``" }
            ]);
            expect(fix("<code>`</code> and <code>``</code>\n")).toBe("`` ` `` and ``` `` ```\n");
        });

        it("does not report it when it is the only backtick of the block", () => {
            expect(find("A <code>`</code> starts it.\n\nUse `a` here.\n")).toEqual([]);
        });

        it("still finds a link after it", () => {
            expect(fix("<code>`</code> and `x` and [a](my page.md)\n")).toBe(
                "`` ` `` and `x` and [a](<my page.md>)\n"
            );
        });

        it("is changed in the text of a link that is changed too", () => {
            expect(fix("[Use <code>`</code>](my page.md) and `x`\n")).toBe("[Use `` ` ``](<my page.md>) and `x`\n");
            expect(fix("#T [Use <code>`</code>](my page.md) and `x`\n")).toBe(
                "# T [Use `` ` ``](<my page.md>) and `x`\n"
            );
        });

        it("keeps inline code that has a tag with three backticks as its text", () => {
            const source = "Example: `<code>```</code>\n[name]: old.md\n[name]: new.md\n[use][name]\n`. See [a](b c.md)\n";
            expect(fix(source)).toBe(source.replace("[a](b c.md)", "[a](<b c.md>)"));
        });

        it("does not read text with code after the colon as a link definition", () => {
            const tag = "[guide]: old.md\n\n[guide]: <code>`</code>\n\n[Use][guide]\n";
            expect(find(tag)).toEqual([]);
            expect(find("[guide]: <code>`</code>\n\n[guide]: old.md\n\n[Use][guide]\n")).toEqual([]);
            expect(find("[guide]: old.md\n\n[guide]: `code`\n\n[Use][guide]\n")).toEqual([]);
        });

        it("does not change a link whose destination has a tag", () => {
            expect(find("[a](<code>`</code> b.md)\n")).toEqual([]);
        });

        it("does not report a tag in a pre block", () => {
            expect(find("<pre><code>`</code> and `x`</pre>\n")).toEqual([]);
            expect(find("<pre>\n<code>`</code> and `x`\n[a](b c.md)\n</pre>\n\n[a](b c.md)\n")).toEqual([
                { kind: "link", line: 6, text: "[a](b c.md)", replacement: "[a](<b c.md>)" }
            ]);
        });

        it("does not report a tag that is the text of inline code", () => {
            expect(find("Use ``<code>`</code>`` and `x`.\n")).toEqual([]);
        });

        it("is changed in a heading without a space", () => {
            expect(fix("#The <code>`</code> and `x`\n")).toBe("# The `` ` `` and `x`\n");
        });
    });

    describe("emphasis with a space inside of the marks", () => {
        it("reports a strong emphasis and an emphasis", () => {
            expect(find("a ** bold ** b and *em *c\n")).toEqual([
                { kind: "emphasis", line: 1, text: "** bold **", replacement: "**bold**" },
                { kind: "emphasis", line: 1, text: "*em *", replacement: "*em* " }
            ]);
            expect(fix("a __ bold __ b and _em _ c\n")).toBe("a __bold__ b and _em_ c\n");
        });

        it("moves the space out of the marks when text is next to them", () => {
            expect(fix("a** bold**b\n")).toBe("a **bold**b\n");
            expect(fix("a**bold **b\n")).toBe("a**bold** b\n");
            expect(fix("*superuser *（管理者）\n")).toBe("*superuser* （管理者）\n");
        });

        it("removes the space at the start and at the end of a line", () => {
            expect(fix("**   Note:** text\n")).toBe("**Note:** text\n");
            expect(fix("text **bold  **\n")).toBe("text **bold**\n");
            expect(fix("> ** Note ** text\n")).toBe("> **Note** text\n");
        });

        it("reads a no-break space as a space", () => {
            expect(fix("a **\u00a0bold** b\n")).toBe("a **bold** b\n");
        });

        it("does not report an emphasis that CommonMark reads", () => {
            expect(find("**bold**, *em*, __bold__, _em_ and **two words**\n")).toEqual([]);
        });

        it("does not report marks that are not an emphasis in HonKit 7", () => {
            expect(find("2 * 3 = 6\n\n* * *\n\n___\n\na \\** b ** c\n\nsnake_case _name\n")).toEqual([]);
        });

        it("does not read the marker of a list item as a mark", () => {
            expect(find("* item\n* other item*\n*\u00a0**head** text\n")).toEqual([]);
            expect(fix("* ** bold ** item\n")).toBe("* **bold** item\n");
            expect(fix("1. * em * item\n")).toBe("1. *em* item\n");
        });

        it("does not report code, a template tag, an HTML tag and an address", () => {
            expect(find("`** code **` and {{ a ** b ** c }}\n\n```\n** code **\n```\n")).toEqual([]);
            expect(find('<a title="* a *">text</a> and https://example.com/a_b_ c_\n')).toEqual([]);
            expect(find("[text](a_b.md) and [other](c_d.md) _\n")).toEqual([]);
        });

        it("reports an emphasis in the text of an emphasis", () => {
            expect(fix("**outer * inner * text**\n")).toBe("**outer *inner* text**\n");
        });

        it("keeps the emphasis that HonKit 7 reads between two signs", () => {
            expect(fix("2 * 3 * 4\n")).toBe("2 *3* 4\n");
        });

        it("does not join the marks with a mark of the text", () => {
            expect(find("download * **.msi** file*\n")).toEqual([]);
        });

        it("is changed in a heading without a space", () => {
            expect(fix("#The ** bold ** title\n")).toBe("# The **bold** title\n");
        });

        it("is changed after the link in it, in the next search", () => {
            const once = fix("** [a](my page.md) **\n");
            expect(once).toBe("** [a](<my page.md>) **\n");
            expect(fix(once)).toBe("**[a](<my page.md>)**\n");
        });

        it("does not report code in a block quote", () => {
            expect(find("> ~~~md\n> ** example **\n> ~~~\n")).toEqual([]);
            expect(find("> text\n>\n>     ** example **\n")).toEqual([]);
            // ">" in a code block that is not in a quote is text of the code
            expect(find("```\n> ```\n** example **\n```\n")).toEqual([]);
        });

        it("ends a code block with its quote, when a quote around it goes on", () => {
            const source = "> > ```\n> > ** code **\n> ** bold ** text\n";
            expect(fix(source)).toBe("> > ```\n> > ** code **\n> **bold** text\n");
        });

        it("reads one more > in a code block of a quote as text of the code", () => {
            // "> > ```" is the text "> ```" of the code, and does not close the code block
            expect(find("> ```\n> > ```\n> ** code **\n> ```\n")).toEqual([]);
        });

        it("reads the text after a block quote whose code block is not closed", () => {
            expect(fix("> ```\n> code\n\n** bold ** text\n")).toBe("> ```\n> code\n\n**bold** text\n");
        });

        it("does not change the name of a link definition, a title and the description of an image", () => {
            expect(find("[Guide][** quick **] and [** short **]\n\n[** quick **]: guide.md\n[** short **]: short.md\n")).toEqual(
                []
            );
            expect(find('[a](b.md "** title **") and ![** alt **](c.png)\n')).toEqual([]);
        });

        it("still reports an emphasis in the text of a link", () => {
            expect(fix("[** bold ** text](a.md)\n")).toBe("[ **bold** text](a.md)\n");
        });

        it("reads a line with many marks in a short time", () => {
            const start = Date.now();
            expect(find(`*${"**".repeat(50000)}\n\n_${"__".repeat(50000)}\n\n${"* a ".repeat(20000)}\n`)).toBeDefined();
            expect(Date.now() - start).toBeLessThan(2000);
        });

        it("is not searched when the option is off", () => {
            expect(findMarkdownMigrationIssues("a ** bold ** b and [a](my page.md)\n", { emphasis: false })).toHaveLength(1);
        });
    });

    describe("link definition that is written twice", () => {
        it("reports the definitions before the last one", () => {
            const source = "[a][Name]\n\n[name]: one.md\n[other]: other.md\n[NAME]: two.md\n";
            expect(findMarkdownMigrationIssues(source).map(({ kind, line, text, usedLine }) => ({ kind, line, text, usedLine }))).toEqual([
                { kind: "definition", line: 3, text: "[name]: one.md", usedLine: 5 }
            ]);
            expect(fix(source)).toBe("[a][Name]\n\n[other]: other.md\n[NAME]: two.md\n");
        });

        it("does not report the same definition, a footnote or a definition in code", () => {
            expect(find("[a][]\n\n[a]: one.md\n[a]: one.md\n")).toEqual([]);
            expect(find("[^1]: one\n[^1]: two\n")).toEqual([]);
            expect(find("[a][]\n\n[a]: one.md\n\n```\n[a]: two.md\n```\n")).toEqual([]);
        });

        it("does not read a line with text after the address as a definition", () => {
            expect(find("[a][]\n\n[a]: The old page is gone.\n\n[a]: two.md\n")).toEqual([]);
            expect(find("[a][]\n\n[a]: two.md\n\n[a]: The old page is gone.\n")).toEqual([]);
        });

        it("compares the whole address when the lines end with spaces", () => {
            expect(fix("[a][]\n\n[a]: v1/guide.md  \n[a]: v2/guide.md  \n")).toBe("[a][]\n\n[a]: v2/guide.md  \n");
        });

        it("reads a title with an escaped quote", () => {
            expect(fix('[a][]\n\n[a]: old.md "The \\"old\\" guide"\n[a]: new.md\n')).toBe("[a][]\n\n[a]: new.md\n");
        });

        it("reads a definition with a title or angle brackets", () => {
            expect(fix('[a][]\n\n[a]: <one.md> "One"\n[a]: two.md (Two)\n')).toBe("[a][]\n\n[a]: two.md (Two)\n");
        });

        it("does not report a name that no link uses", () => {
            expect(find("text\n\n[a]: one.md\n[a]: two.md\n")).toEqual([]);
        });

        it("removes the last line of the file without a line break", () => {
            expect(fix("[a]: one.md\n\n[a][]\n\n[a]: two.md")).toBe("\n[a][]\n\n[a]: two.md");
        });
    });

    describe("a link with the old id of a heading", () => {
        // the headings are in other files, so the caller gives the new id
        const resolveHeadingId = (address: string, id: string) =>
            ({ "page.md#postnew": "post_new", "#パーティ🎉": "パーティ", "my page.md#postnew": "post_new" })[
                `${address}#${id}`
            ];
        const fixAnchors = (source: string) =>
            applyMarkdownMigration(source, findMarkdownMigrationIssues(source, { resolveHeadingId }));

        it("changes the id in a link, an image, a definition and an HTML link", () => {
            expect(fixAnchors("[a](page.md#postnew) and [b](<page.md#postnew>)\n")).toBe(
                "[a](page.md#post_new) and [b](<page.md#post_new>)\n"
            );
            expect(fixAnchors('[a](page.md#postnew "title")\n')).toBe('[a](page.md#post_new "title")\n');
            expect(fixAnchors("[a][b]\n\n[b]: page.md#postnew\n")).toBe("[a][b]\n\n[b]: page.md#post_new\n");
            expect(fixAnchors('<a href="page.md#postnew">a</a>\n')).toBe('<a href="page.md#post_new">a</a>\n');
        });

        it("reads a percent-encoded address and id, and writes the id as the link wrote it", () => {
            expect(fixAnchors("[a](#パーティ🎉) [b](#%E3%83%91%E3%83%BC%E3%83%86%E3%82%A3%F0%9F%8E%89)\n")).toBe(
                "[a](#パーティ) [b](#%E3%83%91%E3%83%BC%E3%83%86%E3%82%A3)\n"
            );
            expect(fixAnchors("[a](my%20page.md#postnew)\n")).toBe("[a](my%20page.md#post_new)\n");
        });

        it("reports the place with the old id and the new id", () => {
            const [issue] = findMarkdownMigrationIssues("text\n\n[a](page.md#postnew)\n", { resolveHeadingId });
            expect(issue).toMatchObject({ kind: "anchor", line: 3, text: "#postnew", replacement: "#post_new" });
            expect(formatMarkdownMigrationIssue("README.md", issue)).toBe(
                `README.md:3 "#postnew" was the id of a heading before HonKit 8.0.1. Use the new id of the heading: "#post_new"`
            );
        });

        it("leaves a link that the caller does not know, code, and text that is not a link", () => {
            const source = "[a](other.md#postnew) `[a](page.md#postnew)` page.md#postnew\n\n```\n[a](page.md#postnew)\n```\n";
            expect(findMarkdownMigrationIssues(source, { resolveHeadingId })).toEqual([]);
        });

        it("does not change the id in a definition that is removed", () => {
            // The first definition is removed, because CommonMark would use it instead of the last one.
            const source = "[ref]\n\n[ref]: #パーティ🎉\n[ref]: page.md#setup\n";
            expect(fixAnchors(source)).toBe("[ref]\n\n[ref]: page.md#setup\n");
        });

        it("does not search for ids without the caller", () => {
            expect(findMarkdownMigrationIssues("[a](page.md#postnew)\n")).toEqual([]);
        });
    });
});
