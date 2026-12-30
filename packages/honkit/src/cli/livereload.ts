import crypto from "crypto";
import fs from "fs";
import http from "http";
import type { AddressInfo } from "net";
import path from "path";
import type { Duplex } from "stream";

/**
 * The livereload server of `honkit serve`.
 *
 * It tells the pages in the browser to reload after a rebuild, with the LiveReload protocol 7:
 * http://livereload.com/api/protocol/
 *
 * - `GET /livereload.js` returns the script for the browser
 * - a WebSocket on `/livereload` receives `{"command":"hello"}` and answers with the `hello` of the server
 * - `changed()` sends `{"command":"reload","path":"..."}` to every connected page
 *
 * The WebSocket part is the subset of RFC 6455 that the protocol needs: small text messages without fragments.
 * https://datatracker.ietf.org/doc/html/rfc6455
 */

export const LIVERELOAD_DEFAULT_PORT = 35729;

// The script is the asset of the built-in livereload plugin
const clientScriptPath = path.join(__dirname, "../../builtin-plugins/livereload/book/plugin.js");

const WEBSOCKET_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
const OPCODE_TEXT = 0x1;
const OPCODE_CLOSE = 0x8;
const OPCODE_PING = 0x9;
const OPCODE_PONG = 0xa;
// A message of the protocol is a small JSON. A larger frame is not a livereload client
const MAX_PAYLOAD_LENGTH = 64 * 1024;
const MAX_CONTROL_PAYLOAD_LENGTH = 125;

type Frame = { opcode: number; payload: Buffer; length: number };

/**
 * Create a frame from the server. A frame from the server is not masked.
 */
export function encodeFrame(opcode: number, payload: Buffer): Buffer {
    const length = payload.length;
    // 0x80: FIN, the frame is the whole message
    if (length < 126) {
        return Buffer.concat([Buffer.from([0x80 | opcode, length]), payload]);
    }
    const header = Buffer.alloc(4);
    header[0] = 0x80 | opcode;
    header[1] = 126;
    header.writeUInt16BE(length, 2);
    return Buffer.concat([header, payload]);
}

/**
 * Read one frame from the head of the buffer.
 * Returns undefined when the buffer does not have the whole frame yet,
 * and throws when the frame is not one that a livereload client sends.
 */
export function decodeFrame(buffer: Buffer): Frame | undefined {
    if (buffer.length < 2) {
        return undefined;
    }
    const isFinal = (buffer[0] & 0x80) !== 0;
    const opcode = buffer[0] & 0x0f;
    const isMasked = (buffer[1] & 0x80) !== 0;
    let payloadLength = buffer[1] & 0x7f;
    let offset = 2;
    if (payloadLength === 126) {
        if (buffer.length < 4) {
            return undefined;
        }
        payloadLength = buffer.readUInt16BE(2);
        offset = 4;
    } else if (payloadLength === 127) {
        throw new Error("The frame is too large");
    }
    // 0x8 and above are control frames (close, ping, pong). Their payload is 125 bytes or less (RFC 6455 5.5)
    const isControl = opcode >= 0x8;
    if (!isFinal || !isMasked || payloadLength > (isControl ? MAX_CONTROL_PAYLOAD_LENGTH : MAX_PAYLOAD_LENGTH)) {
        // A client must mask its frames (RFC 6455 5.1)
        throw new Error("The frame is not supported");
    }
    const length = offset + 4 + payloadLength;
    if (buffer.length < length) {
        return undefined;
    }
    const mask = buffer.subarray(offset, offset + 4);
    const payload = Buffer.from(buffer.subarray(offset + 4, length));
    for (let index = 0; index < payload.length; index++) {
        payload[index] ^= mask[index % 4];
    }
    return { opcode, payload, length };
}

export class LivereloadServer {
    private server: http.Server;
    private clients = new Set<Duplex>();

    constructor() {
        this.server = http.createServer((req, res) => this.onRequest(req, res));
        this.server.on("upgrade", (req, socket) => this.onUpgrade(req, socket));
    }

    /**
     * @param host the address to listen on. All network interfaces when it is not given
     */
    listen(port: number, host?: string): Promise<void> {
        return new Promise((resolve, reject) => {
            this.server.once("error", reject);
            this.server.listen(port, host || undefined, () => {
                this.server.off("error", reject);
                resolve();
            });
        });
    }

    /**
     * The port that the server listens on
     */
    get port(): number {
        return (this.server.address() as AddressInfo).port;
    }

    /**
     * Tell every connected page that the files were changed
     */
    changed(files: string[]): void {
        files.forEach((file) => {
            this.clients.forEach((socket) => {
                this.send(socket, {
                    command: "reload",
                    path: file,
                    liveCSS: true,
                    reloadMissingCSS: true,
                    liveImg: true
                });
            });
        });
    }

    close(): Promise<void> {
        return new Promise((resolve) => {
            this.clients.forEach((socket) => socket.destroy());
            this.clients.clear();
            this.server.close(() => resolve());
        });
    }

    private onRequest(req: http.IncomingMessage, res: http.ServerResponse): void {
        const pathname = (req.url ?? "").split("?")[0];
        if (req.method === "GET" && pathname === "/livereload.js") {
            res.writeHead(200, { "Content-Type": "application/javascript; charset=UTF-8" });
            res.end(fs.readFileSync(clientScriptPath));
            return;
        }
        res.writeHead(404, { "Content-Type": "text/plain; charset=UTF-8" });
        res.end("Not Found");
    }

    private onUpgrade(req: http.IncomingMessage, socket: Duplex): void {
        const key = req.headers["sec-websocket-key"];
        const pathname = (req.url ?? "").split("?")[0];
        if (pathname !== "/livereload" || typeof key !== "string") {
            socket.end("HTTP/1.1 400 Bad Request\r\n\r\n");
            return;
        }
        const accept = crypto
            .createHash("sha1")
            .update(key + WEBSOCKET_GUID)
            .digest("base64");
        socket.write(
            [
                "HTTP/1.1 101 Switching Protocols",
                "Upgrade: websocket",
                "Connection: Upgrade",
                `Sec-WebSocket-Accept: ${accept}`,
                "",
                ""
            ].join("\r\n")
        );
        this.clients.add(socket);

        let received = Buffer.alloc(0);
        const disconnect = () => {
            this.clients.delete(socket);
            socket.destroy();
        };
        socket.on("data", (chunk: Buffer) => {
            received = Buffer.concat([received, chunk]);
            try {
                for (let frame = decodeFrame(received); frame; frame = decodeFrame(received)) {
                    received = received.subarray(frame.length);
                    this.onFrame(socket, frame);
                }
            } catch {
                disconnect();
            }
        });
        socket.on("close", disconnect);
        socket.on("error", disconnect);
    }

    private onFrame(socket: Duplex, frame: Frame): void {
        if (frame.opcode === OPCODE_PING) {
            socket.write(encodeFrame(OPCODE_PONG, frame.payload));
        } else if (frame.opcode === OPCODE_CLOSE) {
            // Answer the close frame, then the client closes the connection
            socket.end(encodeFrame(OPCODE_CLOSE, frame.payload.subarray(0, 2)));
            this.clients.delete(socket);
        } else if (frame.opcode === OPCODE_TEXT) {
            let message: { command?: string };
            try {
                message = JSON.parse(frame.payload.toString("utf8"));
            } catch {
                return;
            }
            if (message && message.command === "hello") {
                this.send(socket, {
                    command: "hello",
                    protocols: ["http://livereload.com/protocols/official-7"],
                    serverName: "honkit"
                });
            }
        }
    }

    private send(socket: Duplex, message: object): void {
        if (!socket.destroyed) {
            socket.write(encodeFrame(OPCODE_TEXT, Buffer.from(JSON.stringify(message), "utf8")));
        }
    }
}
