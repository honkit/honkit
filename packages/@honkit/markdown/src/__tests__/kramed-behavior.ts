import markdown from "../";

const toHTML = (source: string) => markdown.page(source).content.trim();

describe("behavior kept from kramed", () => {
    it("reads a strong emphasis that has punctuation inside and a letter outside", () => {
        expect(toHTML("**強調。**テキスト")).toBe("<p><strong>強調。</strong>テキスト</p>");
        expect(toHTML("これは**「強調」**です")).toBe("<p>これは<strong>「強調」</strong>です</p>");
        expect(toHTML("これは**索引（index）**の作用。")).toBe("<p>これは<strong>索引（index）</strong>の作用。</p>");
    });

    it("leaves other strong emphasis to marked", () => {
        expect(toHTML("**a** and **b**")).toBe("<p><strong>a</strong> and <strong>b</strong></p>");
        expect(toHTML("***both***")).toBe("<p><em><strong>both</strong></em></p>");
        expect(toHTML("**a *b* c**")).toBe("<p><strong>a <em>b</em> c</strong></p>");
        expect(toHTML("2 ** 3 and 4 ** 5")).toBe("<p>2 ** 3 and 4 ** 5</p>");
    });

    it("reads inline Markdown inside the strong emphasis", () => {
        expect(toHTML("これは**`code`。**です")).toBe("<p>これは<strong><code>code</code>。</strong>です</p>");
    });

    it("reads only two tildes as a strikethrough", () => {
        expect(toHTML("~~del~~")).toBe("<p><del>del</del></p>");
        expect(toHTML("~10MB and ~20MB")).toBe("<p>~10MB and ~20MB</p>");
        expect(toHTML("~one~")).toBe("<p>~one~</p>");
    });

    it("reads a link and an image whose address has spaces", () => {
        expect(toHTML("[a](path with space.md)")).toBe('<p><a href="path with space.md">a</a></p>');
        expect(toHTML("![a](my image.png)")).toBe('<p><img src="my image.png" alt="a"></p>');
        expect(toHTML('[a](a.md "title")')).toBe('<p><a href="a.md" title="title">a</a></p>');
    });

    it("writes the address of a link as it is in the source", () => {
        expect(toHTML("[a](日本語.md)")).toBe('<p><a href="日本語.md">a</a></p>');
        expect(toHTML("[a](a%20b.md)")).toBe('<p><a href="a%20b.md">a</a></p>');
        expect(toHTML("[a](a.md?x=1&y=2)")).toBe('<p><a href="a.md?x=1&amp;y=2">a</a></p>');
        expect(toHTML("<https://example.com/?a=1&b=2>")).toBe(
            '<p><a href="https://example.com/?a=1&amp;b=2">https://example.com/?a=1&amp;b=2</a></p>'
        );
        expect(toHTML("https://example.com/日本語")).toBe(
            '<p><a href="https://example.com/日本語">https://example.com/日本語</a></p>'
        );
    });
});
