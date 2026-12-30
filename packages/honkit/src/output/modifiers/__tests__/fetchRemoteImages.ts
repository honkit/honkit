import { loadHtml } from "@honkit/html";
import path from "path";
import http from "http";
import type { AddressInfo } from "net";
import { createTmpDirWithRealPath } from "../../../fs/tmpdir";
import fetchRemoteImages from "../fetchRemoteImages";
import fs from "fs/promises";
import assert from "assert";

// 1x1 transparent PNG
const PNG = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
    "base64"
);

describe("fetchRemoteImages", () => {
    let dir: string;
    let server: http.Server;
    let baseUrl: string;
    beforeAll(async () => {
        server = http.createServer((req, res) => {
            if (["/image.png", "/image.php"].includes(req.url.split("?")[0])) {
                res.writeHead(200, { "Content-Type": "image/png" });
                res.end(PNG);
            } else if (req.url === "/redirect.png") {
                // relative Location header
                res.writeHead(302, { Location: "/image.png" });
                res.end();
            } else {
                res.writeHead(404, { "Content-Type": "text/html" });
                res.end("<h1>Not Found</h1>");
            }
        });
        await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
        baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    });
    afterAll(async () => {
        await new Promise((resolve) => server.close(resolve));
    });
    beforeEach(() => {
        dir = createTmpDirWithRealPath("honkit-fetch-remote-images-test-");
        return fs.rm(dir, { recursive: true, force: true });
    });
    afterEach(() => {
        // remove temporary directory
        return fs.rm(dir, { recursive: true, force: true });
    });

    it("should download image file", async () => {
        const $ = loadHtml(`<img src="${baseUrl}/image.png" />`);

        await fetchRemoteImages(dir, "index.html", $);
        const src = $("img").attr("src");

        assert.ok(!src.startsWith("http"), src);
        assert.deepStrictEqual(await fs.readFile(path.join(dir, src)), PNG);
    });

    it("should download image file and replace with relative path", async () => {
        const $ = loadHtml(`<img src="${baseUrl}/image.png" />`);

        await fetchRemoteImages(dir, "test/index.html", $);
        const src = $("img").attr("src");

        assert.ok(src.startsWith("../"), src);
        assert.deepStrictEqual(await fs.readFile(path.join(dir, "test", src)), PNG);
    });

    it("should not have the query string in the file name, because it would be read as a query string", async () => {
        const $ = loadHtml(`<img src="${baseUrl}/image.png?v=1&path=/a.b/c" />`);

        await fetchRemoteImages(dir, "index.html", $);
        const src = $("img").attr("src");

        assert.match(src, /^[0-9a-f]+\.png$/);
        assert.deepStrictEqual(await fs.readFile(path.join(dir, src)), PNG);
    });

    it("should use the extension of the file in the query string, because the path has no image extension", async () => {
        const $ = loadHtml(`<img src="${baseUrl}/image.php?file=logo.png&v=1" />`);

        await fetchRemoteImages(dir, "index.html", $);

        assert.match($("img").attr("src"), /^[0-9a-f]+\.png$/);
    });

    it("should keep the other attributes of the image", async () => {
        const $ = loadHtml(`<img src="${baseUrl}/image.png" alt="Logo" width="10" />`);

        await fetchRemoteImages(dir, "index.html", $);

        assert.strictEqual($("img").attr("alt"), "Logo");
        assert.strictEqual($("img").attr("width"), "10");
    });

    it("should not follow redirects and keep the remote URL", async () => {
        const url = `${baseUrl}/redirect.png`;
        const $ = loadHtml(`<img src="${url}" />`);

        await fetchRemoteImages(dir, "index.html", $);

        assert.strictEqual($("img").attr("src"), url);
        const files = await fs.readdir(dir).catch(() => []);
        assert.strictEqual(files.length, 0, files.join(","));
    });

    it("should keep the remote URL and not write the error page when the response is not 2xx", async () => {
        const url = `${baseUrl}/not-found.png`;
        const $ = loadHtml(`<img src="${url}" />`);

        await fetchRemoteImages(dir, "index.html", $);

        assert.strictEqual($("img").attr("src"), url);
        const files = await fs.readdir(dir).catch(() => []);
        assert.strictEqual(files.length, 0, files.join(","));
    });
});
