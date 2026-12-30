import fs from "fs";
import os from "os";
import path from "path";
import { createTmpDirWithRealPath } from "../../fs/tmpdir";
import { expectOutputToMatchSnapshot } from "./__helpers__/integration";
import {
    connectLivereload,
    eventually,
    getRebuildLogs,
    isPortClosed,
    LivereloadClient,
    ServeProcess,
    startServe
} from "./__helpers__/serve";

/**
 * Tests of `honkit serve`: the first build, the HTTP server, the file watcher and the livereload server.
 *
 * A test starts `honkit serve` as a child process on a copy of the fixture book, changes a file,
 * and waits for the log of the rebuild. It does not sleep for a fixed time, except to check that nothing happens
 * and to save one file twice.
 */
vi.setConfig({ testTimeout: 120 * 1000 });

const FIXTURE = "serve";

let serve: ServeProcess | undefined;
let livereload: LivereloadClient | undefined;

const stopAll = async () => {
    livereload?.close();
    livereload = undefined;
    await serve?.stop();
    serve = undefined;
};

const bookFile = (filePath: string) => path.join(serve!.bookDir, filePath);
const writeBookFile = (filePath: string, content: string) => fs.writeFileSync(bookFile(filePath), content);
const outputFile = (filePath: string) => path.join(serve!.outputDir, filePath);
const readOutputFile = (filePath: string) => fs.readFileSync(outputFile(filePath), "utf8");
const getModifiedTimes = (filePaths: string[]) =>
    Object.fromEntries(filePaths.map((filePath) => [filePath, fs.statSync(outputFile(filePath)).mtimeMs]));

const ALL_PAGES = ["index.html", "chapter.html", "guide/index.html", "guide/setup.html"];
const LIVERELOAD_SCRIPT = "gitbook/gitbook-plugin-livereload/plugin.js";
// The config of the livereload plugin in a page, when --lrport is not the default port
const livereloadConfig = () => `"livereload":{"port":${serve!.lrport}}`;

describe("honkit serve: first build and HTTP server", () => {
    beforeAll(async () => {
        serve = await startServe(FIXTURE);
    });
    afterAll(stopAll);

    it("when the book is served, the output matches the snapshot", () => {
        // The snapshot is the output with the default --lrport, which has no port in the config of the plugin.
        // The test uses a free port, so compare a copy of the output without the port.
        const copyDir = createTmpDirWithRealPath("honkit-serve-output-");
        try {
            fs.cpSync(serve!.outputDir, copyDir, { recursive: true });
            ALL_PAGES.forEach((page) => {
                const pagePath = path.join(copyDir, page);
                fs.writeFileSync(pagePath, fs.readFileSync(pagePath, "utf8").replace(livereloadConfig(), `"livereload":{}`));
            });
            expectOutputToMatchSnapshot(copyDir, "serve");
        } finally {
            fs.rmSync(copyDir, { recursive: true, force: true });
        }
    });

    it("when --lrport is not the default port, every page has the port for the livereload script", () => {
        ALL_PAGES.forEach((page) => {
            expect(readOutputFile(page)).toContain(livereloadConfig());
        });
    });

    it("when the book is served with livereload, every page loads the livereload script", () => {
        ALL_PAGES.forEach((page) => {
            expect(readOutputFile(page)).toContain(LIVERELOAD_SCRIPT);
        });
    });

    it("when a page is requested on --port, the built HTML is returned", async () => {
        const response = await fetch(serve!.url("/chapter.html"));

        expect(response.status).toBe(200);
        expect(response.headers.get("content-type")).toBe("text/html; charset=UTF-8");
        expect(await response.text()).toBe(readOutputFile("chapter.html"));
    });

    it("when a URL has a query string, the file of the path is returned", async () => {
        const response = await fetch(serve!.url("/chapter.html?key=value"));

        expect(response.status).toBe(200);
        expect(await response.text()).toBe(readOutputFile("chapter.html"));
    });

    it("when the root is requested, index.html is returned", async () => {
        const response = await fetch(serve!.url("/"));

        expect(response.status).toBe(200);
        expect(await response.text()).toBe(readOutputFile("index.html"));
    });

    it("when a directory is requested without a trailing slash, it redirects to the directory", async () => {
        const response = await fetch(serve!.url("/guide"), { redirect: "manual" });

        expect(response.status).toBe(301);
        expect(response.headers.get("location")).toBe("/guide/");
    });

    it("when a directory is requested with a trailing slash, its index.html is returned", async () => {
        const response = await fetch(serve!.url("/guide/"));

        expect(response.status).toBe(200);
        expect(await response.text()).toBe(readOutputFile("guide/index.html"));
    });

    it("when a file does not exist, 404 is returned", async () => {
        const response = await fetch(serve!.url("/not-found.html"));

        expect(response.status).toBe(404);
    });
});

describe("honkit serve: rebuild on changes", () => {
    afterEach(stopAll);

    it("when a page is changed, only the HTML of the page is written again", async () => {
        serve = await startServe(FIXTURE);
        const before = getModifiedTimes(ALL_PAGES);

        const logs = await serve.rebuildAfter(() => {
            writeBookFile("chapter.md", "# Chapter\n\nThe changed text of the chapter.\n");
        }, bookFile("chapter.md"));

        await eventually(() => {
            expect(readOutputFile("chapter.html")).toContain("The changed text of the chapter.");
        });
        const after = getModifiedTimes(ALL_PAGES);
        expect(after["chapter.html"]).toBeGreaterThan(before["chapter.html"]);
        expect(after["index.html"]).toBe(before["index.html"]);
        expect(after["guide/index.html"]).toBe(before["guide/index.html"]);
        expect(after["guide/setup.html"]).toBe(before["guide/setup.html"]);
        // A partial build does not parse the book again
        expect(logs.some((line) => line.includes("(full rebuild)"))).toBe(false);
    });

    it("when SUMMARY.md is changed, the whole book is built again and every page has the new table of contents", async () => {
        serve = await startServe(FIXTURE);

        const logs = await serve.rebuildAfter(() => {
            writeBookFile(
                "SUMMARY.md",
                [
                    "# Summary",
                    "",
                    "* [Introduction](README.md)",
                    "* [Guide](guide/README.md)",
                    "    * [Setup](guide/setup.md)",
                    "* [Notes of the book](notes.md)",
                    ""
                ].join("\n")
            );
        }, bookFile("SUMMARY.md"));

        expect(logs.some((line) => line.includes("(full rebuild)"))).toBe(true);
        await eventually(() => {
            // notes.md was an asset and is a page now
            expect(fs.existsSync(outputFile("notes.html"))).toBe(true);
            ["index.html", "guide/index.html", "guide/setup.html", "notes.html"].forEach((page) => {
                const html = readOutputFile(page);
                expect(html).toContain("Notes of the book");
                expect(html).not.toContain("chapter.html");
            });
            // chapter.md was a page and is an asset now
            expect(fs.existsSync(outputFile("chapter.html"))).toBe(false);
            expect(fs.existsSync(outputFile("chapter.md"))).toBe(true);
        });
    });

    it("when book.json is changed, the whole book is built again", async () => {
        serve = await startServe(FIXTURE);
        const before = getModifiedTimes(ALL_PAGES);

        const logs = await serve.rebuildAfter(() => {
            writeBookFile("book.json", JSON.stringify({ title: "Changed title" }));
        }, bookFile("book.json"));

        expect(logs.some((line) => line.includes("(full rebuild)"))).toBe(true);
        await eventually(() => {
            const after = getModifiedTimes(ALL_PAGES);
            ALL_PAGES.forEach((page) => {
                expect(after[page]).toBeGreaterThan(before[page]);
            });
        });
    });

    it("when book.json is changed, the new values are used for the pages", async () => {
        serve = await startServe(FIXTURE);
        expect(readOutputFile("chapter.html")).toContain("<title>Chapter · Serve fixture</title>");

        await serve.rebuildAfter(() => {
            writeBookFile("book.json", JSON.stringify({ title: "Changed title" }));
        }, bookFile("book.json"));

        await eventually(() => {
            ALL_PAGES.forEach((page) => {
                expect(readOutputFile(page)).toContain("· Changed title</title>");
            });
        });
    });

    it("when book.json is saved with a syntax error, the error is reported and the next change is built", async () => {
        serve = await startServe(FIXTURE);

        const from = serve.logs().length;
        writeBookFile("book.json", '{ "title": ');
        await serve.waitForLog("Rebuild failed", from);
        // The last output is still served
        const response = await fetch(serve.url("/chapter.html"));
        expect(response.status).toBe(200);
        expect(await response.text()).toContain("<title>Chapter · Serve fixture</title>");

        // A file watcher reports two changes of one file as one change when they are made within a short time
        // (50ms with chokidar), and the test writes faster than a person saves. Leave a gap before the second save.
        await new Promise((resolve) => setTimeout(resolve, 500));
        await serve.rebuildAfter(() => {
            writeBookFile("book.json", JSON.stringify({ title: "Repaired title" }));
        }, bookFile("book.json"));
        await eventually(() => {
            expect(readOutputFile("chapter.html")).toContain("<title>Chapter · Repaired title</title>");
        });
    });

    it("when book.json is saved in two writes, the book is built with the whole file", async () => {
        serve = await startServe(FIXTURE);

        // Some editors and fs.writeFileSync on Windows empty the file first and write the content after,
        // and the watcher reports the first write. The build must not read the empty file.
        // https://github.com/honkit/honkit/actions/runs/46321519421/job/141530487097
        const from = serve.logs().length;
        const file = bookFile("book.json");
        fs.writeFileSync(file, "");
        await new Promise((resolve) => setTimeout(resolve, 20));
        fs.writeFileSync(file, JSON.stringify({ title: "Saved in two writes" }));
        await serve.waitForLog("generation finished with success", from);
        await eventually(() => {
            expect(readOutputFile("chapter.html")).toContain("<title>Chapter · Saved in two writes</title>");
        });
        expect(serve.logs().slice(from).some((line) => line.includes("Rebuild failed"))).toBe(false);
    });

    it("when a new page fails to build and is repaired, the page is built by the next change", async () => {
        serve = await startServe(FIXTURE);
        // The page is in SUMMARY.md, but its file does not exist yet
        await serve.rebuildAfter(() => {
            writeBookFile("SUMMARY.md", "# Summary\n\n* [Introduction](README.md)\n* [Draft](draft.md)\n");
        }, bookFile("SUMMARY.md"));

        const from = serve.logs().length;
        writeBookFile("draft.md", "# Draft\n\n{% if %}\n");
        await serve.waitForLog("Rebuild failed", from);

        // See the test of book.json with a syntax error for the gap
        await new Promise((resolve) => setTimeout(resolve, 500));
        await serve.rebuildAfter(() => {
            writeBookFile("draft.md", "# Draft\n\nThe repaired draft.\n");
        }, bookFile("draft.md"));
        await eventually(() => {
            expect(readOutputFile("draft.html")).toContain("The repaired draft.");
        });
    });

    it("when a Markdown file is added, it is copied to the output", async () => {
        serve = await startServe(FIXTURE);

        const logs = await serve.rebuildAfter(() => {
            writeBookFile("added.md", "# Added\n");
        }, bookFile("added.md"));

        expect(logs.some((line) => line.includes("(full rebuild)"))).toBe(true);
        await eventually(() => {
            expect(fs.existsSync(outputFile("added.md"))).toBe(true);
        });
    });

    it("when a file that is not a page format is added, it is copied by the next full rebuild", async () => {
        serve = await startServe(FIXTURE);

        // Only book.json, book.js, _layouts and the page formats (.md, .adoc, ...) are watched
        writeBookFile("image.svg", "<svg xmlns='http://www.w3.org/2000/svg'/>");
        const logs = await serve.rebuildAfter(() => {
            writeBookFile("added.md", "# Added\n");
        }, bookFile("added.md"));

        expect(getRebuildLogs(logs).some((line) => line.includes("image.svg"))).toBe(false);
        await eventually(() => {
            expect(fs.existsSync(outputFile("image.svg"))).toBe(true);
        });
    });

    it("when a file is removed, it stays in the output until the next full rebuild", async () => {
        serve = await startServe(FIXTURE);
        expect(fs.existsSync(outputFile("notes.md"))).toBe(true);

        // The removal is reported and no rebuild starts
        const from = serve.logs().length;
        fs.rmSync(bookFile("notes.md"));
        await serve.waitForLog(`${bookFile("notes.md")} does not exist in file system.`, from);
        expect(fs.existsSync(outputFile("notes.md"))).toBe(true);

        // A full rebuild creates the output again without the removed file
        await serve.rebuildAfter(() => {
            writeBookFile("added.md", "# Added\n");
        }, bookFile("added.md"));
        await eventually(() => {
            expect(fs.existsSync(outputFile("added.md"))).toBe(true);
            expect(fs.existsSync(outputFile("notes.md"))).toBe(false);
        });
    });

    it("when the output folder is inside the book, the output does not start another rebuild", async () => {
        // https://github.com/honkit/honkit/issues/491
        // notes.md is copied to the output on every rebuild, and "out/notes.md" matches the watched "**/*.md"
        serve = await startServe(FIXTURE, { output: "out" });
        expect(fs.existsSync(outputFile("notes.md"))).toBe(true);

        await serve.rebuildAfter(() => {
            writeBookFile("chapter.md", "# Chapter\n\nFirst change.\n");
        }, bookFile("chapter.md"));
        // If the output had started a rebuild, its log would be printed before the rebuild of the second change
        await serve.rebuildAfter(() => {
            writeBookFile("guide/setup.md", "# Setup\n\nSecond change.\n");
        }, bookFile("guide/setup.md"));

        const rebuilt = getRebuildLogs(serve.logs());
        expect(rebuilt.filter((line) => line.includes(serve!.outputDir))).toEqual([]);
        expect(rebuilt.filter((line) => line.includes(bookFile("chapter.md")))).not.toEqual([]);
        expect(rebuilt.filter((line) => line.includes(bookFile("guide/setup.md")))).not.toEqual([]);
    });
});

describe("honkit serve: livereload", () => {
    afterEach(stopAll);

    it("when a page is rebuilt, the reload message is sent from the --lrport port", async () => {
        serve = await startServe(FIXTURE);
        livereload = await connectLivereload(serve.lrport);

        await serve.rebuildAfter(() => {
            writeBookFile("chapter.md", "# Chapter\n\nThe changed text of the chapter.\n");
        }, bookFile("chapter.md"));

        // The path is the changed source file. livereload.js reloads the page when the path is not a CSS or an image.
        expect(await livereload.nextMessage("reload")).toMatchObject({
            command: "reload",
            path: bookFile("chapter.md")
        });
    });

    it("when the whole book is rebuilt, the reload message is sent after the build", async () => {
        serve = await startServe(FIXTURE);
        livereload = await connectLivereload(serve.lrport);

        await serve.rebuildAfter(() => {
            writeBookFile("added.md", "# Added\n");
        }, bookFile("added.md"));

        expect(await livereload.nextMessage("reload")).toMatchObject({
            command: "reload",
            path: bookFile("added.md")
        });
        // The message is sent after the output is written, so the browser loads the new output
        expect(fs.existsSync(outputFile("added.md"))).toBe(true);
    });

    it("when the book has languages, the pages of each language have the port of --lrport", async () => {
        serve = await startServe("multilingual");

        // The page to choose a language (index.html) has no scripts
        expect(readOutputFile("en/index.html")).toContain(livereloadConfig());
        expect(readOutputFile("ja/index.html")).toContain(livereloadConfig());
    });

    it("when book.json sets another port for the livereload plugin, the pages have the port of --lrport", async () => {
        serve = await startServe(FIXTURE, {
            prepare: (bookDir) => {
                fs.writeFileSync(
                    path.join(bookDir, "book.json"),
                    JSON.stringify({ title: "Serve fixture", pluginsConfig: { livereload: { port: 1 } } })
                );
            }
        });

        ALL_PAGES.forEach((page) => {
            expect(readOutputFile(page)).toContain(livereloadConfig());
        });
    });

    it("when --lrport is 0, a free port is used and the pages have the port", async () => {
        // The last --lrport is used, so this replaces the port that startServe() chose
        serve = await startServe(FIXTURE, { args: ["--lrport=0"] });

        const log = serve.logs().find((line) => line.startsWith("Live reload server started on port:"));
        const lrport = Number(log?.split(":")[1]);
        expect(lrport).toBeGreaterThan(0);
        expect(readOutputFile("chapter.html")).toContain(`"livereload":{"port":${lrport}}`);
        livereload = await connectLivereload(lrport);
    });

    it("when the livereload script is requested from the --lrport port, it is returned", async () => {
        serve = await startServe(FIXTURE);

        const response = await fetch(`http://127.0.0.1:${serve.lrport}/livereload.js`);

        expect(response.status).toBe(200);
        expect(response.headers.get("content-type")).toContain("javascript");
    });
});

describe("honkit serve: options", () => {
    afterEach(stopAll);

    // An empty value was the only way to turn off --live and --watch before "--no-<name>" was added
    it.each([["--no-live"], ["--live=false"], ["--live="]])(
        "when %s is given, a change is rebuilt but there is no livereload",
        async (option) => {
            serve = await startServe(FIXTURE, { args: [option] });

            expect(await isPortClosed(serve.lrport)).toBe(true);
            ALL_PAGES.forEach((page) => {
                expect(readOutputFile(page)).not.toContain(LIVERELOAD_SCRIPT);
            });

            await serve.rebuildAfter(() => {
                writeBookFile("chapter.md", "# Chapter\n\nThe changed text of the chapter.\n");
            }, bookFile("chapter.md"));
            await eventually(() => {
                const html = readOutputFile("chapter.html");
                expect(html).toContain("The changed text of the chapter.");
                expect(html).not.toContain(LIVERELOAD_SCRIPT);
            });
        }
    );

    it.each([["--no-watch"], ["--watch=false"], ["--watch="]])(
        "when %s is given, a change is not rebuilt and there is no livereload",
        async (option) => {
            serve = await startServe(FIXTURE, { args: [option], watch: false });

            expect(await isPortClosed(serve.lrport)).toBe(true);
            ALL_PAGES.forEach((page) => {
                expect(readOutputFile(page)).not.toContain(LIVERELOAD_SCRIPT);
            });
            const response = await fetch(serve.url("/chapter.html"));
            expect(response.status).toBe(200);

            const from = serve.logs().length;
            writeBookFile("chapter.md", "# Chapter\n\nThe changed text of the chapter.\n");
            writeBookFile("added.md", "# Added\n");
            // There is no event to wait for when nothing should happen, so this is a fixed wait.
            // It can not make the test fail by being too short.
            await new Promise((resolve) => setTimeout(resolve, 1000));

            expect(getRebuildLogs(serve.logs().slice(from))).toEqual([]);
            expect(readOutputFile("chapter.html")).toContain("The original text of the chapter.");
            expect(fs.existsSync(outputFile("added.md"))).toBe(false);
        }
    );

    it("when an option that is on by default is before the path of the book, the book of the path is served", async () => {
        // "--watch <book>" must not read the path as the value of --watch
        serve = await startServe(FIXTURE, { argsBeforeBook: ["--watch", "--live"] });

        expect(readOutputFile("chapter.html")).toContain("The original text of the chapter.");
        const response = await fetch(serve.url("/chapter.html"));
        expect(response.status).toBe(200);
    });

    // A signal ends a process on Windows without running the handler of SIGINT
    const itOnPosix = process.platform === "win32" ? it.skip : it;
    itOnPosix("when CTRL+C is pressed with --no-watch, the server is closed and the process exits", async () => {
        serve = await startServe(FIXTURE, { args: ["--no-watch"], watch: false });

        await serve.interrupt();

        expect(await isPortClosed(serve.port)).toBe(true);
    });

    it("when --watch=true and --live=true are given, a change is rebuilt with livereload", async () => {
        serve = await startServe(FIXTURE, { args: ["--watch=true", "--live=true"] });

        expect(await isPortClosed(serve.lrport)).toBe(false);
        expect(readOutputFile("chapter.html")).toContain(LIVERELOAD_SCRIPT);
        await serve.rebuildAfter(() => {
            writeBookFile("chapter.md", "# Chapter\n\nThe changed text of the chapter.\n");
        }, bookFile("chapter.md"));
    });

    // An IPv4 address of this machine on a network, such as "192.168.1.10". Undefined when the machine has no network.
    const networkAddress = Object.values(os.networkInterfaces())
        .flat()
        .find((address) => address && address.family === "IPv4" && !address.internal)?.address;

    it("when --host is not given, the servers listen on all network interfaces", async () => {
        serve = await startServe(FIXTURE);

        expect(serve.logs()).toContain(`Serving book on http://localhost:${serve.port}`);
        expect(await isPortClosed(serve.port)).toBe(false);
        if (networkAddress) {
            expect(await isPortClosed(serve.port, networkAddress)).toBe(false);
            expect(await isPortClosed(serve.lrport, networkAddress)).toBe(false);
        }
    });

    it("when --host is 127.0.0.1, the servers are reachable only from this machine", async () => {
        serve = await startServe(FIXTURE, { args: ["--host=127.0.0.1"] });

        expect(serve.logs()).toContain(`Serving book on http://127.0.0.1:${serve.port}`);
        expect(await isPortClosed(serve.port)).toBe(false);
        expect(await isPortClosed(serve.lrport)).toBe(false);
        if (networkAddress) {
            expect(await isPortClosed(serve.port, networkAddress)).toBe(true);
            expect(await isPortClosed(serve.lrport, networkAddress)).toBe(true);
        }
    });
});
