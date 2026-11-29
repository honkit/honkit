import fs from "fs";
import path from "path";
import honkit from "../../index";
import { createTmpDirWithRealPath } from "../../fs/tmpdir";

/**
 * Tools that use HonKit as a library may call the Q-style methods on the promises that it returns.
 * These promises keep the methods until the next major version.
 */
type QPromise<T> = Promise<T> & { nodeify(callback: (error: unknown, value?: T) => void): void };

const Q_METHODS = ["fail", "fin", "spread", "tap", "thenResolve", "progress", "nodeify"];

const expectQMethods = (value: unknown) => {
    expect(value).toBeInstanceOf(Promise);
    Q_METHODS.forEach((name) => {
        expect(typeof (value as Record<string, unknown>)[name]).toBe("function");
    });
};

describe("promises of require(\"honkit\")", () => {
    let root: string;

    beforeAll(() => {
        root = createTmpDirWithRealPath("honkit-library-promise-");
        fs.writeFileSync(path.join(root, "README.md"), "# Introduction\n");
        fs.writeFileSync(path.join(root, "SUMMARY.md"), "# Summary\n\n* [Introduction](README.md)\n");
        fs.writeFileSync(path.join(root, "GLOSSARY.md"), "## HonKit\n\nA book builder\n");
    });

    afterAll(() => {
        fs.rmSync(root, { recursive: true, force: true });
    });

    it("the methods of createNodeFS() return promises with the Q-style methods", async () => {
        const bookFS = honkit.createNodeFS(root);
        const readDir = bookFS.readDir(".");
        expectQMethods(readDir);
        expect((await readDir).toArray()).toEqual(expect.arrayContaining(["README.md", "SUMMARY.md"]));
        expectQMethods(bookFS.read("README.md"));
        expectQMethods(bookFS.readAsString("README.md"));
        expectQMethods(bookFS.exists("README.md"));
        expectQMethods(bookFS.statFile("README.md"));
        expectQMethods(bookFS.listAllFiles(".", () => true));
        await new Promise<void>((resolve, reject) => {
            (bookFS.readAsString("README.md") as unknown as QPromise<string>).nodeify((error, content) => {
                if (error) {
                    reject(error);
                    return;
                }
                expect(content).toBe("# Introduction\n");
                resolve();
            });
        });
    });

    it("Parse, the parser of a File, and toText of Summary and Glossary return promises with the Q-style methods", async () => {
        const book = honkit.Book.createForFS(honkit.createNodeFS(root));
        const parseBook = honkit.Parse.parseBook(book);
        expectQMethods(parseBook);
        const parsed = await parseBook;

        const parser = honkit.File.createWithFilepath("SUMMARY.md").getParser();
        const parseSummary = parser.parseSummary("# Summary\n\n* [Introduction](README.md)\n", { baseDirectory: "" });
        expectQMethods(parseSummary);
        await parseSummary;

        const summaryText = parsed.getSummary().toText(".md");
        expectQMethods(summaryText);
        await expect(summaryText).resolves.toContain("[Introduction](README.md)");

        const glossaryText = parsed.getGlossary().toText(".md");
        expectQMethods(glossaryText);
        await expect(glossaryText).resolves.toContain("HonKit");
    });
});
