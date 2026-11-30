import fs from "fs";
import os from "os";
import path from "path";
import Book from "../../models/book";
import Config from "../../models/config";
import createNodeFS from "../../fs/node";
import loadForBook from "../loadForBook";

describe("loadForBook", () => {
    let bookDir: string;

    beforeEach(() => {
        // The book is outside of the directory of HonKit, as it is with `npm install -g honkit`
        bookDir = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), "honkit-load-for-book-")));
    });

    afterEach(() => {
        fs.rmSync(bookDir, { recursive: true, force: true });
    });

    const loadPluginNames = async (plugins: string[]) => {
        const book = Book.createForFS(createNodeFS(bookDir))
            .setLogLevel("disabled")
            .setConfig(Config.createWithValues({ plugins }));
        return await loadForBook(book);
    };

    it("should load a plugin from node_modules of the book", async () => {
        const pluginDir = path.join(bookDir, "node_modules", "gitbook-plugin-local-test");
        fs.mkdirSync(pluginDir, { recursive: true });
        fs.writeFileSync(
            path.join(pluginDir, "package.json"),
            JSON.stringify({ name: "gitbook-plugin-local-test", version: "1.0.0", engines: { honkit: "*" } })
        );
        fs.writeFileSync(path.join(pluginDir, "index.js"), "module.exports = {};");

        const plugins = await loadPluginNames(["local-test"]);

        expect(plugins.find((plugin) => plugin.getName() === "local-test")?.getPath()).toBe(pluginDir);
    });

    it("should load the default plugins from HonKit when the book does not have them", async () => {
        const plugins = await loadPluginNames([]);

        const theme = plugins.find((plugin) => plugin.getName() === "theme-default");
        expect(theme.getPath()).toMatch(/theme-default$/);
    });
});
