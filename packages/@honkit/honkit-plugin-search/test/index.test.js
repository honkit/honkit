const { describe, it } = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const plugin = require(path.join(root, "index.js"));
const pkg = require(path.join(root, "package.json"));

describe("honkit-plugin-search", () => {
    it("declares the search assets", () => {
        assert.deepStrictEqual(plugin.book, {
            assets: "./assets",
            js: ["search-engine.js", "search.js"],
            css: ["search.css"]
        });
    });

    it("ships every declared asset", () => {
        const assetsDir = path.join(root, plugin.book.assets);
        for (const file of [...plugin.book.js, ...plugin.book.css]) {
            assert.ok(fs.existsSync(path.join(assetsDir, file)), `${file} is missing`);
        }
    });

    it("publishes the files that HonKit loads", () => {
        for (const entry of ["index.js", "assets", "_layouts"]) {
            assert.ok(pkg.files.includes(entry), `${entry} is not in package.json files`);
        }
        assert.ok(fs.existsSync(path.join(root, "_layouts/website/page.html")));
    });
});
