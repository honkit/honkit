import { spawn, type ChildProcess } from "node:child_process";
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { createServer, type AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
// `test` of ../helpers.ts aborts requests to other origins than the static server.
// This test uses the server of `honkit serve` and the livereload server, so it uses the `test` of Playwright.
import { expect, test } from "@playwright/test";

/**
 * `honkit serve` reloads the page in the browser when a file of the book is changed.
 *
 * The file watcher, the rebuild and the message of the livereload server are tested in
 * packages/honkit/src/__tests__/integration/serve.integration.test.ts.
 * This test checks the part that needs a browser: the script of the page connects to the server and reloads.
 */

const require = createRequire(import.meta.url);
const honkitBin = path.join(path.dirname(require.resolve("honkit/package.json")), "bin", "honkit.js");

const getFreePort = () =>
    new Promise<number>((resolve, reject) => {
        const server = createServer();
        server.on("error", reject);
        server.listen(0, () => {
            const { port } = server.address() as AddressInfo;
            server.close(() => resolve(port));
        });
    });

/**
 * Start `honkit serve` and wait for the log line that includes `readyLog`
 */
const startServe = (bookDir: string, port: number, lrport: number, readyLog: string) =>
    new Promise<ChildProcess>((resolve, reject) => {
        const child = spawn(
            process.execPath,
            [honkitBin, "serve", bookDir, `--port=${port}`, `--lrport=${lrport}`, "--log=debug"],
            { stdio: ["ignore", "pipe", "pipe"] }
        );
        let logs = "";
        const onData = (chunk: Buffer) => {
            logs += chunk.toString();
            if (logs.includes(readyLog)) {
                resolve(child);
            }
        };
        child.stdout.on("data", onData);
        child.stderr.on("data", onData);
        child.once("exit", () => reject(new Error(`honkit serve exited before "${readyLog}".\n${logs}`)));
    });

test("when a page is changed while honkit serve is running, the browser reloads and shows the new content", async ({
    page
}) => {
    const bookDir = realpathSync(mkdtempSync(path.join(tmpdir(), "honkit-e2e-serve-")));
    writeFileSync(path.join(bookDir, "SUMMARY.md"), "# Summary\n\n* [Introduction](README.md)\n");
    writeFileSync(path.join(bookDir, "README.md"), "# Introduction\n\nThe original text.\n");
    const port = await getFreePort();
    // Not the default port 35729: the page must connect to the port of --lrport
    const lrport = await getFreePort();
    // The file watcher prints this message when it is ready to report changes
    const serve = await startServe(bookDir, port, lrport, "watching for changes");
    try {
        // The script is ready to reload after it received the "hello" message of the server
        const livereloadConnected = new Promise<string>((resolve) => {
            page.on("websocket", (webSocket) => {
                webSocket.once("framereceived", () => resolve(webSocket.url()));
            });
        });
        await page.goto(`http://localhost:${port}/`);
        await expect(page.getByText("The original text.")).toBeVisible();
        expect(await livereloadConnected).toBe(`ws://localhost:${lrport}/livereload`);
        // A value on `window` is lost when the page is loaded again
        await page.evaluate(() => {
            (window as { loadedBeforeChange?: boolean }).loadedBeforeChange = true;
        });

        writeFileSync(path.join(bookDir, "README.md"), "# Introduction\n\nThe changed text.\n");

        await expect(page.getByText("The changed text.")).toBeVisible();
        expect(
            await page.evaluate(() => (window as { loadedBeforeChange?: boolean }).loadedBeforeChange)
        ).toBeUndefined();
    } finally {
        const exited = new Promise((resolve) => serve.once("exit", resolve));
        serve.kill();
        await exited;
        rmSync(bookDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    }
});

test("when a page on another host loads /livereload.js of the livereload server, it reloads after a change", async ({
    page,
    baseURL
}) => {
    const bookDir = realpathSync(mkdtempSync(path.join(tmpdir(), "honkit-e2e-serve-")));
    writeFileSync(path.join(bookDir, "SUMMARY.md"), "# Summary\n\n* [Introduction](README.md)\n");
    writeFileSync(path.join(bookDir, "README.md"), "# Introduction\n\nThe original text.\n");
    const port = await getFreePort();
    const lrport = await getFreePort();
    const serve = await startServe(bookDir, port, lrport, "watching for changes");
    try {
        const livereloadConnected = new Promise<string>((resolve) => {
            page.on("websocket", (webSocket) => {
                webSocket.once("framereceived", () => resolve(webSocket.url()));
            });
        });
        // A page of the static server (127.0.0.1) that was built without livereload
        await page.goto(`${baseURL}book/`);
        const reloaded = page.waitForEvent("load");
        await page.addScriptTag({ url: `http://localhost:${lrport}/livereload.js` });
        // The server is the host of the script (localhost), not the host of the page (127.0.0.1)
        expect(await livereloadConnected).toBe(`ws://localhost:${lrport}/livereload`);

        writeFileSync(path.join(bookDir, "README.md"), "# Introduction\n\nThe changed text.\n");

        await reloaded;
    } finally {
        const exited = new Promise((resolve) => serve.once("exit", resolve));
        serve.kill();
        await exited;
        rmSync(bookDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    }
});
