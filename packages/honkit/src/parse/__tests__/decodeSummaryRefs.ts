import Book from "../../models/book";
import createMockFS from "../../fs/mock";
import decodeSummaryRefs from "../decodeSummaryRefs";

const refsOf = (book: Book, refs: string[]) =>
    decodeSummaryRefs(book, [{ articles: refs.map((ref) => ({ ref, articles: [] })) }]).then((parts) =>
        parts[0].articles.map((article) => article.ref)
    );

describe("decodeSummaryRefs", () => {
    const book = Book.createForFS(
        createMockFS({
            "my page.md": "# My page",
            "日本語 フォルダ": { "ページ.md": "# ページ" },
            "file name.pdf": "pdf",
            "a%20b.md": "# A file whose name has %20",
            "a b.md": "# A file whose name has a space",
            "notes.md": { "README.md": "# A folder named like a page" },
            "Notes#1.md": "# Hash",
            "API:setup.md": "# Colon",
            "release)notes.md": "# Parenthesis"
        })
    );

    it("decodes a ref to a page by its encoded name, and keeps the anchor", async () => {
        expect(
            await refsOf(book, [
                "my%20page.md",
                "%E6%97%A5%E6%9C%AC%E8%AA%9E%20%E3%83%95%E3%82%A9%E3%83%AB%E3%83%80/%E3%83%9A%E3%83%BC%E3%82%B8.md#section"
            ])
        ).toEqual(["my page.md", "日本語 フォルダ/ページ.md#section"]);
    });

    it("keeps a ref as written when it is not encoded, external, or empty", async () => {
        expect(await refsOf(book, ["my page.md", "https://example.com/a%20b.md", ""])).toEqual([
            "my page.md",
            "https://example.com/a%20b.md",
            ""
        ]);
    });

    it("keeps a ref as written when a file with the name as written exists", async () => {
        expect(await refsOf(book, ["a%20b.md"])).toEqual(["a%20b.md"]);
    });

    it("keeps a ref as written when the decoded file is not a page, is a folder, or does not exist", async () => {
        expect(await refsOf(book, ["file%20name.pdf", "notes%2Emd", "not%20found.md"])).toEqual([
            "file%20name.pdf",
            "notes%2Emd",
            "not%20found.md"
        ]);
    });

    it("keeps a ref as written when the decoded name would be read as an anchor, a scheme or the end of the link", async () => {
        expect(await refsOf(book, ["Notes%231.md", "API%3Asetup.md", "release%29notes.md", "a%2Fb.md"])).toEqual([
            "Notes%231.md",
            "API%3Asetup.md",
            "release%29notes.md",
            "a%2Fb.md"
        ]);
    });
});
