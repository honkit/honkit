import Book from "../../models/book";
import Config from "../../models/config";
import createMockFS from "../../fs/mock";
import encodeBook from "../encodeBook";

describe("encodeBook", () => {
    test("book contains the variables of the config", () => {
        const book = Book.createForFS(createMockFS({})).setConfig(
            Config.createWithValues({ variables: { name: "HonKit", language: "ja" } })
        );

        expect(encodeBook(book).book).toEqual({ language: "ja", name: "HonKit" });
    });

    test("an undefined variable does not hide the language of the book", () => {
        const parent = Book.createForFS(createMockFS({}));
        const book = Book.createFromParent(parent, "fr").setConfig(
            // like `variables: { language: process.env.BOOK_LANGUAGE }` in book.js
            Config.createWithValues({ variables: { language: undefined, name: "HonKit" } })
        );

        const result: Record<string, unknown> = encodeBook(book).book;

        expect(result.language).toBe("fr");
        expect(result.name).toBe("HonKit");
    });
});
