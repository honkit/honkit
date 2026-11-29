import fs from "fs";
import path from "path";
import honkit from "../../index";
import { createTmpDirWithRealPath } from "../../fs/tmpdir";

/**
 * Tools that use HonKit as a library get native promises.
 * The Q-style methods of GitBook were removed in HonKit 8: use `then`, `catch` and `finally`.
 */
const Q_METHODS = ["fail", "fin", "spread", "tap", "thenResolve", "progress", "nodeify"];

const expectNativePromise = (value: unknown) => {
    expect(value).toBeInstanceOf(Promise);
    Q_METHODS.forEach((name) => {
        expect((value as Record<string, unknown>)[name]).toBeUndefined();
    });
};

describe('promises of require("honkit")', () => {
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

    it("the methods of createNodeFS() return native promises", async () => {
        const bookFS = honkit.createNodeFS(root);
        const readDir = bookFS.readDir(".");
        expectNativePromise(readDir);
        expect((await readDir).toArray()).toEqual(expect.arrayContaining(["README.md", "SUMMARY.md"]));
        const readAsString = bookFS.readAsString("README.md");
        expectNativePromise(readAsString);
        await expect(readAsString).resolves.toBe("# Introduction\n");
        expectNativePromise(bookFS.exists("README.md"));
    });

    it("Parse, the parser of a File, and toText of Summary and Glossary return native promises", async () => {
        const book = honkit.Book.createForFS(honkit.createNodeFS(root));
        const parseBook = honkit.Parse.parseBook(book);
        expectNativePromise(parseBook);
        const parsed = await parseBook;

        const parser = honkit.File.createWithFilepath("SUMMARY.md").getParser();
        const parseSummary = parser.parseSummary("# Summary\n\n* [Introduction](README.md)\n", { baseDirectory: "" });
        expectNativePromise(parseSummary);
        await parseSummary;

        const summaryText = parsed.getSummary().toText(".md");
        expectNativePromise(summaryText);
        await expect(summaryText).resolves.toContain("[Introduction](README.md)");

        const glossaryText = parsed.getGlossary().toText(".md");
        expectNativePromise(glossaryText);
        await expect(glossaryText).resolves.toContain("HonKit");
    });
});
