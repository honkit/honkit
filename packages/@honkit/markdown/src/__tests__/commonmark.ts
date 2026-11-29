import markdown from "../";

const toHTML = (source: string) => markdown.page(source).content.trim();

describe("emphasis in Chinese, Japanese and Korean text", () => {
    it("reads an emphasis that has punctuation inside and a letter outside", () => {
        expect(toHTML("**強調。**テキスト")).toBe("<p><strong>強調。</strong>テキスト</p>");
        expect(toHTML("これは**「強調」**です")).toBe("<p>これは<strong>「強調」</strong>です</p>");
        expect(toHTML("これは**索引（index）**の作用。")).toBe("<p>これは<strong>索引（index）</strong>の作用。</p>");
        expect(toHTML("これは*「強調」*です")).toBe("<p>これは<em>「強調」</em>です</p>");
        expect(toHTML("**이 괄호(parenthesis)**가")).toBe("<p><strong>이 괄호(parenthesis)</strong>가</p>");
        expect(toHTML("これは**`code`。**です")).toBe("<p>これは<strong><code>code</code>。</strong>です</p>");
    });

    it("reads other text by the rules of CommonMark", () => {
        expect(toHTML("**a** and **b**")).toBe("<p><strong>a</strong> and <strong>b</strong></p>");
        expect(toHTML("**a.**b")).toBe("<p>**a.**b</p>");
        expect(toHTML("** text**")).toBe("<p>** text**</p>");
        expect(toHTML("snake_case_name")).toBe("<p>snake_case_name</p>");
        expect(toHTML("**foo `bar.**baz` qux**")).toBe("<p><strong>foo <code>bar.**baz</code> qux</strong></p>");
    });
});

describe("issues of the legacy parser that CommonMark fixes", () => {
    // https://github.com/honkit/honkit/issues/234
    it("reads an address in angle brackets", () => {
        expect(toHTML("![](<.gitbook/assets/image (69).png>)")).toBe(
            '<p><img src=".gitbook/assets/image%20(69).png" alt=""></p>'
        );
    });

    // https://github.com/honkit/honkit/issues/311
    it("reads an address that has parentheses", () => {
        expect(toHTML("[Pola](https://en.wikipedia.org/wiki/Pola_(Italian_province))")).toBe(
            '<p><a href="https://en.wikipedia.org/wiki/Pola_(Italian_province)">Pola</a></p>'
        );
    });
});

describe("links follow CommonMark, not the legacy parser", () => {
    it("does not read an address with spaces that is not in angle brackets", () => {
        expect(toHTML("[a](path with space.md)")).toBe("<p>[a](path with space.md)</p>");
    });

    it("writes the address percent-encoded", () => {
        expect(toHTML("[a](<path with space.md>)")).toBe('<p><a href="path%20with%20space.md">a</a></p>');
        expect(toHTML("[a](日本語.md)")).toBe('<p><a href="%E6%97%A5%E6%9C%AC%E8%AA%9E.md">a</a></p>');
    });
});
