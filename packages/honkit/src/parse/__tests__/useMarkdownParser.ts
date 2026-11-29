import os from "os";
import parsers from "../../parsers";
import { isLegacyMarkdownParser, useMarkdownParser } from "../useMarkdownParser";

const createBook = (parser: string | undefined, root: string) => ({
    getRoot: () => root,
    getConfig: () => ({
        getValue: (key: string, defaultValue: string) => (key === "markdown.parser" && parser ? parser : defaultValue)
    })
});

const toHTML = async (source: string) => (await parsers.get("markdown").parsePage(source, { baseDirectory: "" })).content;

describe("useMarkdownParser", () => {
    afterEach(() => {
        useMarkdownParser(createBook(undefined, __dirname));
    });

    it("uses the CommonMark parser by default", async () => {
        useMarkdownParser(createBook(undefined, __dirname));
        expect(isLegacyMarkdownParser()).toBe(false);
        expect(await toHTML("#Title")).toContain("<p>#Title</p>");
    });

    it("uses the parser of HonKit 7 for legacy, when the package is installed in the book", async () => {
        useMarkdownParser(createBook("legacy", __dirname));
        expect(isLegacyMarkdownParser()).toBe(true);
        expect(await toHTML("#Title")).toContain("<h1");

        useMarkdownParser(createBook("default", __dirname));
        expect(isLegacyMarkdownParser()).toBe(false);
        expect(await toHTML("#Title")).toContain("<p>#Title</p>");
    });

    it("tells how to install the package, when legacy is chosen and the package is not in the book", () => {
        expect(() => useMarkdownParser(createBook("legacy", os.tmpdir()))).toThrow(
            'Install it: npm install --save-dev @honkit/markdown-legacy'
        );
        expect(isLegacyMarkdownParser()).toBe(false);
    });
});
