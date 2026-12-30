import events from "events";
import http from "http";
import send from "send";
import { withResolvers } from "../utils/async";

class Server extends events.EventEmitter {
    private running: http.Server;
    private dir: null;
    private port: number;
    private sockets: any[];
    constructor() {
        super();
        this.running = null;
        this.dir = null;
        this.port = 0;
        this.sockets = [];
    }

    /**
     Return true if the server is running

     @return {boolean}
     */
    isRunning() {
        return !!this.running;
    }

    /**
     Stop the server

     @return {Promise}
     */
    stop() {
        const that = this;

        if (!this.isRunning()) return Promise.resolve();

        const d = withResolvers();
        this.running.close((err) => {
            that.running = null;
            that.emit("state", false);

            if (err) d.reject(err);
            else d.resolve();
        });

        for (let i = 0; i < this.sockets.length; i++) {
            this.sockets[i].destroy();
        }

        return d.promise;
    }

    /**
     Start the server

     @return {Promise}
     */
    start(dir, port, host?: string) {
        const that = this;

        let pre = Promise.resolve();
        port = port || 8004;

        if (that.isRunning()) pre = this.stop();
        return pre.then(() => {
            const d = withResolvers();

            that.running = http.createServer((req, res) => {
                // Render error
                function error(err) {
                    res.statusCode = err.status || 500;
                    res.end(err.message);
                }

                const requestURL = parseRequestURL(req.url);
                if (!requestURL) {
                    res.statusCode = 400;
                    res.end("Bad Request");
                    return;
                }

                // Redirect to directory's index.html
                function redirect() {
                    const resultURL = addSlashToPathname(req.url);

                    res.statusCode = 301;
                    res.setHeader("Location", resultURL);
                    res.end(`Redirecting to ${resultURL}`);
                }

                res.setHeader("X-Current-Location", req.url);

                // Send file
                send(req, requestURL.pathname, {
                    root: dir
                })
                    .on("error", error)
                    .on("directory", redirect)
                    .pipe(res);
            });

            that.running.on("connection", (socket) => {
                that.sockets.push(socket);
                socket.setTimeout(4000);
                socket.on("close", () => {
                    that.sockets.splice(that.sockets.indexOf(socket), 1);
                });
            });

            // Without a host, Node.js listens on all network interfaces
            that.running.listen(port, host || undefined, () => {
                that.port = port;
                that.dir = dir;
                that.emit("state", true);
                d.resolve();
            });

            return d.promise;
        });
    }
}

/**
 * Parse the request target of an HTTP request ("/path?query").
 * Returns undefined when it can not be parsed.
 *
 * The origin is prepended instead of being used as a base URL,
 * because `new URL("//docs/page", base)` reads "docs" as a host name and `new URL("//", base)` throws.
 */
export function parseRequestURL(requestTarget: string): URL | undefined {
    const href = requestTarget.startsWith("/") ? `http://localhost${requestTarget}` : requestTarget;
    return URL.canParse(href) ? new URL(href) : undefined;
}

/**
 * Appends a trailing slash to the pathname of a request target.
 *
 * @param uri - Request target without a trailing slash (e.g. "/foo?q=1")
 * @returns The same path with a trailing slash appended to the pathname.
 * Leading slashes are collapsed, so that the result is never a "//host/" redirect to another site.
 */
export function addSlashToPathname(uri: string): string {
    const parsed = parseRequestURL(uri);
    if (!parsed) {
        return "/";
    }
    const pathname = `${parsed.pathname}/`.replace(/^\/+/, "/");
    return pathname + parsed.search + parsed.hash;
}

export default Server;
