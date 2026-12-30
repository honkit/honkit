import open from "open";
import Immutable from "immutable";
import Parse from "../parse";
import Output from "../output";
import Modifiers from "../modifiers";

import options from "./options";
import getBook from "./getBook";
import getOutputFolder from "./getOutputFolder";
import Server from "./server";
import watch from "./watch";
import { shouldFullRebuild } from "./shouldFullRebuild";
import { clearCache } from "../output/page-cache";
import fs from "fs";
import { LIVERELOAD_DEFAULT_PORT, LivereloadServer } from "./livereload";
import { withResolvers } from "../utils/async";

let server, lrPath;
let lrServer: LivereloadServer | undefined;

function triggerLiveReload() {
    if (lrPath) {
        lrServer.changed([lrPath]);
    }
}

function waitForCtrlC() {
    const d = withResolvers();

    process.once("SIGINT", () => {
        d.resolve();
    });

    return d.promise;
}

function startServer(args, kwargs) {
    const outputFolder = getOutputFolder(args);
    const port = kwargs.port;
    const host: string = kwargs.host || "";
    // The port that the server listens on: `--lrport 0` lets the OS choose a free port
    const lrport = lrServer ? lrServer.port : Number(kwargs.lrport);
    const browser = kwargs["browser"];
    const book = getBook(args, kwargs);
    const hasWatch = kwargs["watch"];
    const hasOpen = kwargs["open"];
    // The livereload server starts only with the file watcher, so the pages need the script only then
    const hasLiveReloading = hasWatch && kwargs["live"];
    const reload = kwargs["reload"];
    const Generator = Output.getGenerator(kwargs.format);
    const logger = book.getLogger();
    logger.info.ok("Starting server ...");
    let lastOutput = null;
    return Promise.all([
        server.start(outputFolder, port, host),
        generateBook({
            book,
            outputFolder,
            hasLiveReloading,
            lrport,
            Generator,
            reload
        }).then((output) => {
            lastOutput = output;
            return output;
        })
    ])
        .then(() => {
            const url = `http://${toURLHost(host)}:${port}`;
            console.log(`Serving book on ${url}`);
            if (hasOpen) {
                open(url, { app: browser });
            }
        })
        .then(() => {
            if (!hasWatch) {
                // Close the server, otherwise it keeps the process running after CTRL+C
                return waitForCtrlC().then(() => server.stop());
            }
            // A file can be saved while it is being edited, for example book.json with a syntax error.
            // Report the error and keep serving the last output, so that the next change is built again.
            const onRebuildError = (error) => {
                logger.error.ln("Rebuild failed");
                logger.error.ln((error && (error.stack || error.message)) || error);
            };
            // update book immutably. does not use book again
            // Pass outputFolder to watch to prevent infinite rebuild loops
            // https://github.com/honkit/honkit/issues/491
            const watcher = watch({
                watchDir: book.getRoot(),
                outputFolder,
                callback: (error, filepath, eventType) => {
                    if (error) {
                        console.error(error);
                        return;
                    }
                    // If the file does not exist in file system, show a warning and skip
                    // Probably, the file has been deleted
                    if (!fs.existsSync(filepath)) {
                        logger.warn.ok(`${filepath} does not exist in file system.`);
                        return;
                    }
                    // set livereload path
                    lrPath = filepath;

                    // Full rebuild is required for:
                    // 1. Structure files (SUMMARY.md, GLOSSARY.md, book.json, book.js)
                    // 2. New file additions (to update asset list and page structure)
                    const needsFullRebuild = shouldFullRebuild(filepath, eventType);

                    // Incremental update for existing pages (only for .md files that don't require full rebuild)
                    if (lastOutput && filepath.endsWith(".md") && !needsFullRebuild) {
                        logger.warn.ok("Rebuild " + filepath);
                        const changedOutput = lastOutput.reloadPage(lastOutput.book.getContentRoot(), filepath).merge({
                            incrementalChangeFileSet: Immutable.Set([filepath])
                        });
                        return incrementalBuild({
                            output: changedOutput,
                            Generator
                        })
                            .then(() => {
                                if (hasLiveReloading) triggerLiveReload();
                            })
                            .then(undefined, onRebuildError);
                    }

                    // Full rebuild for structure changes, new files, or non-markdown files
                    const reason = needsFullRebuild ? " (full rebuild)" : "";
                    logger.info.ok("Rebuild " + filepath + reason);
                    return generateBook({
                        book,
                        outputFolder,
                        hasLiveReloading,
                        lrport,
                        Generator,
                        reload
                    })
                        .then((output) => {
                            lastOutput = output;
                            if (hasLiveReloading) triggerLiveReload();
                        })
                        .then(undefined, (error) => {
                            // The last output does not know the pages of the failed build,
                            // so the next change must be a full rebuild, not a partial build on the old output
                            lastOutput = null;
                            onRebuildError(error);
                        });
                }
            });
            // A change made before this point may be missed, because the watcher is still scanning the book.
            // The integration tests of `honkit serve` wait for this message before changing a file.
            // chokidar 3 can emit "ready" more than once, and the first one is the end of the scan.
            watcher.once("ready", () => {
                logger.debug.ln("watching for changes");
            });
        });
}

/**
 * The host of the URL to open for a server that listens on `host`.
 * "0.0.0.0", its short form "0" and "::" mean all network interfaces and are not addresses to open,
 * and an IPv6 address needs brackets.
 */
function toURLHost(host: string): string {
    if (host === "" || host === "0.0.0.0" || host === "0" || host === "::") {
        return "localhost";
    }
    return host.includes(":") ? `[${host}]` : host;
}

/**
 * Tell the script of the livereload plugin the port of the livereload server.
 *
 * The script connects to the default port when the option is not set.
 * The option is not added for the default port, so that the output is the same as before,
 * but a port that the book sets itself is replaced: the page must connect to the server of this process.
 */
function setLivereloadPort(config, lrport: number) {
    const key = "pluginsConfig.livereload.port";
    if (lrport === LIVERELOAD_DEFAULT_PORT && config.getValue(key) === undefined) {
        return config;
    }
    return config.setValue(key, lrport);
}

function generateBook({ book, outputFolder, hasLiveReloading, lrport, Generator, reload }) {
    // Stop server if running
    if (reload) {
        book.getLogger().info.ok(`Clear cache`);
        clearCache();
    }

    return Parse.parseBook(book).then((resultBook) => {
        if (hasLiveReloading) {
            // Enable livereload plugin
            let config = resultBook.getConfig();
            // @ts-expect-error ts-migrate(2554) FIXME: Expected 3 arguments, but got 2.
            config = Modifiers.Config.addPlugin(config, "livereload");
            resultBook = resultBook.set("config", setLivereloadPort(config, lrport));
            // A book of a language is built with its own config and the plugins of the parent book
            if (resultBook.isMultilingual()) {
                const languageBooks = resultBook.getBooks().map((languageBook) => {
                    return languageBook.set("config", setLivereloadPort(languageBook.getConfig(), lrport));
                });
                resultBook = resultBook.set("books", languageBooks);
            }
        }

        return Output.generate(Generator, resultBook, {
            root: outputFolder
        });
    });
}

function incrementalBuild({ output, Generator }) {
    return Output.incrementalBuild(Generator, output);
}

export default {
    name: "serve [book] [output]",
    description: "serve the book as a website for testing",
    options: [
        {
            name: "port",
            description: "Port for server to listen on",
            defaults: 4000
        },
        {
            name: "host",
            valueName: "host",
            description:
                'Address for the server and the livereload server to listen on, such as "127.0.0.1". All network interfaces when it is not set',
            defaults: ""
        },
        {
            name: "lrport",
            description: "Port for livereload server to listen on",
            defaults: 35729
        },
        {
            name: "watch",
            description: "Enable file watcher and live reloading",
            defaults: true
        },
        {
            name: "live",
            description: "Enable live reloading",
            defaults: true
        },
        {
            name: "open",
            description: "Enable opening book in browser",
            defaults: false
        },
        {
            name: "browser",
            description: "Specify browser for opening book",
            defaults: ""
        },
        options.log,
        options.format,
        options.reload
    ],
    exec: function (args, kwargs) {
        server = new Server();
        const hasWatch = kwargs["watch"];
        const hasLiveReloading = kwargs["live"];

        return Promise.resolve()
            .then(() => {
                if (!hasWatch || !hasLiveReloading) {
                    return;
                }

                lrServer = new LivereloadServer();

                return Promise.resolve(lrServer.listen(Number(kwargs.lrport), kwargs.host || "")).then(() => {
                    console.log("Live reload server started on port:", lrServer.port);
                    console.log("Press CTRL+C to quit ...");
                    console.log("");
                });
            })
            .then(() => {
                return startServer(args, kwargs);
            });
    }
};
