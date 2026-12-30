import fs from "fs";
import net from "net";
import path from "path";
import { ChildProcess, spawn } from "child_process";
import { once } from "events";
import WebSocket from "ws";
import { createTmpDirWithRealPath } from "../../../fs/tmpdir";
import { getFixtureDir } from "./integration";

const honkitBin = path.join(__dirname, "../../../../bin/honkit.js");
const builtCli = path.join(__dirname, "../../../../lib/bin.js");

const LOG_SERVING = "Serving book on";
const LOG_WATCHING = "watching for changes";
const LOG_REBUILD = "Rebuild ";
const LOG_FINISHED = "generation finished with success";

// The limit for a log line to appear. It is not a time to sleep: a wait ends as soon as the line appears.
// A start of `honkit serve` took more than 10 seconds on the Windows runner of GitHub Actions.
// https://github.com/honkit/honkit/pull/521#issuecomment-4831670906
const LOG_TIMEOUT_MS = 30 * 1000;

// oxlint-disable-next-line no-control-regex
const stripAnsi = (text: string) => text.replace(/\u001b\[[0-9;]*m/g, "");

/**
 * Ask the OS for ports that are not in use.
 * `--port 0` can not be used, because `honkit serve` does not print the port that the OS assigned.
 *
 * All ports are open at the same time before they are closed:
 * the OS can assign a port again as soon as it is closed, so two calls in a row can return the same one.
 */
async function getFreePorts(count: number): Promise<number[]> {
    const servers = await Promise.all(
        Array.from({ length: count }, async () => {
            const server = net.createServer().listen(0);
            await once(server, "listening");
            return server;
        })
    );
    const ports = servers.map((server) => (server.address() as net.AddressInfo).port);
    await Promise.all(servers.map((server) => once(server.close(), "close")));
    return ports;
}

export type ServeOptions = {
    /**
     * Additional command line arguments
     */
    args?: string[];
    /**
     * Change the copy of the fixture book before `honkit serve` starts
     */
    prepare?: (bookDir: string) => void;
    /**
     * Command line arguments that are placed before the path of the book
     */
    argsBeforeBook?: string[];
    /**
     * Set false when the arguments turn the file watcher off.
     * `startServe()` does not wait for the file watcher then.
     */
    watch?: boolean;
    /**
     * Output folder as a path relative to the book.
     * `honkit serve` uses `_book` when it is not given.
     */
    output?: string;
};

export type ServeProcess = {
    /**
     * A copy of the fixture book. A test can change the files in it
     */
    bookDir: string;
    outputDir: string;
    port: number;
    lrport: number;
    /**
     * URL of a file on the server of `honkit serve`
     */
    url: (pathname: string) => string;
    /**
     * Every line that `honkit serve` has printed, without colors
     */
    logs: () => string[];
    /**
     * Wait until a line that includes `text` is printed at `from` or later.
     * Returns the index of the line.
     */
    waitForLog: (text: string, from?: number) => Promise<number>;
    /**
     * Change the book and wait until the rebuild for the change has finished.
     * Returns the lines that were printed for the rebuild.
     *
     * @param change changes a file of the book
     * @param changedFile wait for the rebuild of this file. Any rebuild when it is not given
     */
    rebuildAfter: (change: () => void, changedFile?: string) => Promise<string[]>;
    /**
     * Send SIGINT, like CTRL+C in a terminal, and wait until `honkit serve` exits.
     * Not for Windows: a signal ends the process there without running its handlers.
     */
    interrupt: () => Promise<void>;
    /**
     * Stop `honkit serve` and remove the copy of the book
     */
    stop: () => Promise<void>;
};

/**
 * Copy a fixture book into a temporary directory and start `honkit serve` on it as a child process.
 * It resolves when the first build has finished, the server is listening,
 * and the file watcher is ready (unless `watch: false` is given).
 *
 * `honkit serve` keeps running and has state in module variables,
 * so it runs as a child process with the built CLI. Run `pnpm run build` before the test.
 */
export async function startServe(fixtureName: string, options: ServeOptions = {}): Promise<ServeProcess> {
    if (!fs.existsSync(builtCli)) {
        throw new Error(`"${builtCli}" is not found. Run "pnpm run build" before the tests of honkit serve.`);
    }
    const args = options.args ?? [];
    const tmpDir = createTmpDirWithRealPath("honkit-serve-");
    const bookDir = path.join(tmpDir, "book");
    fs.cpSync(getFixtureDir(fixtureName), bookDir, { recursive: true });
    options.prepare?.(bookDir);
    const outputDir = path.join(bookDir, options.output ?? "_book");
    const [port, lrport] = await getFreePorts(2);

    const lines: string[] = [];
    const listeners = new Set<() => void>();
    let exited = false;

    const child: ChildProcess = spawn(
        process.execPath,
        [
            honkitBin,
            "serve",
            ...(options.argsBeforeBook ?? []),
            bookDir,
            ...(options.output ? [outputDir] : []),
            `--port=${port}`,
            `--lrport=${lrport}`,
            // The message of the file watcher is printed at the debug level
            "--log=debug",
            ...args
        ],
        {
            cwd: tmpDir,
            stdio: ["ignore", "pipe", "pipe"],
            env: { ...process.env, NO_COLOR: "1", FORCE_COLOR: "0" }
        }
    );
    const exitPromise = new Promise<void>((resolve) => {
        child.once("exit", () => {
            exited = true;
            listeners.forEach((listener) => listener());
            resolve();
        });
    });
    const collectLines = (stream: NodeJS.ReadableStream) => {
        let rest = "";
        stream.setEncoding("utf8");
        stream.on("data", (chunk: string) => {
            const parts = (rest + chunk).split(/\r?\n/);
            rest = parts.pop() ?? "";
            parts.forEach((line) => lines.push(stripAnsi(line)));
            listeners.forEach((listener) => listener());
        });
    };
    collectLines(child.stdout!);
    collectLines(child.stderr!);

    const waitForLog = (text: string, from = 0): Promise<number> => {
        return new Promise((resolve, reject) => {
            const fail = (reason: string) => {
                cleanup();
                reject(
                    new Error(`${reason} while waiting for the log "${text}".\nLogs of honkit serve:\n${lines.join("\n")}`)
                );
            };
            const check = () => {
                const index = lines.findIndex((line, lineIndex) => lineIndex >= from && line.includes(text));
                if (index !== -1) {
                    cleanup();
                    resolve(index);
                } else if (exited) {
                    fail("honkit serve exited");
                }
            };
            const timer = setTimeout(() => fail(`Timeout of ${LOG_TIMEOUT_MS}ms`), LOG_TIMEOUT_MS);
            const cleanup = () => {
                clearTimeout(timer);
                listeners.delete(check);
            };
            listeners.add(check);
            check();
        });
    };

    const stop = async () => {
        if (!exited) {
            child.kill();
        }
        await exitPromise;
        // Windows may keep a file locked for a moment after the process exited
        fs.rmSync(tmpDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    };

    try {
        await waitForLog(LOG_SERVING);
        if (options.watch !== false) {
            await waitForLog(LOG_WATCHING);
        }
    } catch (error) {
        await stop();
        throw error;
    }

    return {
        bookDir,
        outputDir,
        port,
        lrport,
        url: (pathname) => `http://127.0.0.1:${port}${pathname}`,
        logs: () => lines.slice(),
        waitForLog,
        rebuildAfter: async (change, changedFile) => {
            const from = lines.length;
            change();
            const startIndex = await waitForLog(changedFile ? `${LOG_REBUILD}${changedFile}` : LOG_REBUILD, from);
            const endIndex = await waitForLog(LOG_FINISHED, startIndex);
            return lines.slice(from, endIndex + 1);
        },
        interrupt: async () => {
            child.kill("SIGINT");
            await exitPromise;
        },
        stop
    };
}

/**
 * The lines of "Rebuild <file>": one line for each rebuild that the file watcher started
 */
export const getRebuildLogs = (lines: string[]) => lines.filter((line) => line.includes(LOG_REBUILD));

/**
 * Run the assertion again until it passes.
 * Use it for the output of a rebuild: the file watcher may report one change twice,
 * and then the output is written again just after the first rebuild has finished.
 */
export async function eventually(assertion: () => void | Promise<void>, timeoutMs = 10 * 1000): Promise<void> {
    const deadline = Date.now() + timeoutMs;
    for (;;) {
        try {
            await assertion();
            return;
        } catch (error) {
            if (Date.now() > deadline) {
                throw error;
            }
            await new Promise((resolve) => setTimeout(resolve, 50));
        }
    }
}

export type LivereloadMessage = { command: string; [key: string]: unknown };

export type LivereloadClient = {
    /**
     * Wait for the next message of the command from the server.
     * A message is returned only once.
     */
    nextMessage: (command: string) => Promise<LivereloadMessage>;
    /**
     * Messages that are received and not yet returned by `nextMessage`
     */
    pendingMessages: () => LivereloadMessage[];
    close: () => void;
};

/**
 * Connect to the livereload server in the same way as `livereload.js` in the browser does:
 * open a WebSocket on `/livereload` and exchange the `hello` messages.
 * http://livereload.com/api/protocol/
 */
export async function connectLivereload(lrport: number): Promise<LivereloadClient> {
    const socket = new WebSocket(`ws://127.0.0.1:${lrport}/livereload`);
    const messages: LivereloadMessage[] = [];
    const listeners = new Set<() => void>();
    socket.on("message", (data) => {
        messages.push(JSON.parse(data.toString()));
        listeners.forEach((listener) => listener());
    });
    const nextMessage = (command: string): Promise<LivereloadMessage> => {
        return new Promise((resolve, reject) => {
            const check = () => {
                const index = messages.findIndex((message) => message.command === command);
                if (index !== -1) {
                    cleanup();
                    resolve(messages.splice(index, 1)[0]);
                }
            };
            const timer = setTimeout(() => {
                cleanup();
                reject(
                    new Error(
                        `Timeout of ${LOG_TIMEOUT_MS}ms while waiting for the livereload message "${command}". Received: ${JSON.stringify(messages)}`
                    )
                );
            }, LOG_TIMEOUT_MS);
            const cleanup = () => {
                clearTimeout(timer);
                listeners.delete(check);
            };
            listeners.add(check);
            check();
        });
    };
    await new Promise<void>((resolve, reject) => {
        socket.once("open", () => resolve());
        socket.once("error", reject);
    });
    socket.send(
        JSON.stringify({
            command: "hello",
            protocols: ["http://livereload.com/protocols/official-7"],
            ver: "2.0.8"
        })
    );
    await nextMessage("hello");
    return {
        nextMessage,
        pendingMessages: () => messages.slice(),
        close: () => socket.terminate()
    };
}

/**
 * Resolves true when nothing listens on the port
 */
export function isPortClosed(port: number, host = "127.0.0.1"): Promise<boolean> {
    return new Promise((resolve) => {
        const socket = net.connect(port, host);
        socket.once("connect", () => {
            socket.destroy();
            resolve(false);
        });
        socket.once("error", () => resolve(true));
    });
}
