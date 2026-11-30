import fs from "fs";
import os from "os";
import path from "path";
import Book from "../../models/book";
import Config from "../../models/config";
import createNodeFS from "../../fs/node";
import loadForBook from "../loadForBook";

describe("loadForBook", () => {
    let tmpRoot: string;
    let bookDir: string;
    let externalCwd: string;

    beforeEach(() => {
        tmpRoot = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), "honkit-load-for-book-")));
        bookDir = path.join(tmpRoot, "book");
        externalCwd = path.join(tmpRoot, "external-cwd");
        fs.mkdirSync(bookDir, { recursive: true });
        fs.mkdirSync(externalCwd, { recursive: true });
    });

    afterEach(() => {
        fs.rmSync(tmpRoot, { recursive: true, force: true });
    });

    it("should load plugins installed in the book's local node_modules even from a different cwd", async () => {
        const pluginDir = path.join(bookDir, "node_modules", "gitbook-plugin-local-test");
        fs.mkdirSync(pluginDir, { recursive: true });
        fs.writeFileSync(
            path.join(pluginDir, "package.json"),
            JSON.stringify({
                name: "gitbook-plugin-local-test",
                version: "1.0.0",
                main: "index.js",
                engines: {
                    honkit: "*"
                }
            })
        );
        fs.writeFileSync(path.join(pluginDir, "index.js"), "module.exports = {};");

        const book = Book.createForFS(createNodeFS(bookDir))
            .setLogLevel("disabled")
            .setConfig(Config.createWithValues({ plugins: ["local-test"] }));

        const originalCwd = process.cwd();
        process.chdir(externalCwd);
        try {
            const plugins = await loadForBook(book);
            const loaded = plugins.find((plugin) => plugin.getName() === "local-test");
            expect(loaded).toBeDefined();
            expect(loaded?.getPath()).toBe(pluginDir);
        } finally {
            process.chdir(originalCwd);
        }
    });
});
