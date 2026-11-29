import WebSocket from "ws";
import { decodeFrame, encodeFrame, LivereloadServer } from "../livereload";

/**
 * Create a frame as a client does: the payload is masked
 */
const encodeClientFrame = (opcode: number, payload: Buffer, options: { final?: boolean } = {}) => {
    const mask = Buffer.from([0x11, 0x22, 0x33, 0x44]);
    const masked = Buffer.from(payload);
    for (let index = 0; index < masked.length; index++) {
        masked[index] ^= mask[index % 4];
    }
    const first = (options.final === false ? 0 : 0x80) | opcode;
    const header =
        payload.length < 126
            ? Buffer.from([first, 0x80 | payload.length])
            : Buffer.from([first, 0x80 | 126, payload.length >> 8, payload.length & 0xff]);
    return Buffer.concat([header, mask, masked]);
};

describe("decodeFrame", () => {
    it("when the buffer has a masked text frame, the payload is unmasked", () => {
        const frame = decodeFrame(encodeClientFrame(0x1, Buffer.from('{"command":"hello"}')));

        expect(frame?.opcode).toBe(0x1);
        expect(frame?.payload.toString()).toBe('{"command":"hello"}');
    });

    it("when the payload is 126 bytes or more, the length is read from the next 2 bytes", () => {
        const payload = Buffer.from("a".repeat(300));
        const buffer = encodeClientFrame(0x1, payload);

        const frame = decodeFrame(buffer);

        expect(frame?.payload.equals(payload)).toBe(true);
        expect(frame?.length).toBe(buffer.length);
    });

    it("when the buffer has a part of a frame, undefined is returned", () => {
        const buffer = encodeClientFrame(0x1, Buffer.from("a".repeat(300)));

        [0, 1, 3, 7, buffer.length - 1].forEach((length) => {
            expect(decodeFrame(buffer.subarray(0, length))).toBeUndefined();
        });
    });

    it("when the buffer has two frames, the length of the first frame tells where the second starts", () => {
        const first = encodeClientFrame(0x1, Buffer.from("first"));
        const second = encodeClientFrame(0x1, Buffer.from("second"));
        const buffer = Buffer.concat([first, second]);

        const frame = decodeFrame(buffer);

        expect(frame?.payload.toString()).toBe("first");
        expect(decodeFrame(buffer.subarray(frame!.length))?.payload.toString()).toBe("second");
    });

    it("when the frame is not masked, it throws", () => {
        expect(() => decodeFrame(encodeFrame(0x1, Buffer.from("not masked")))).toThrow();
    });

    it("when the frame is a fragment, it throws", () => {
        expect(() => decodeFrame(encodeClientFrame(0x1, Buffer.from("fragment"), { final: false }))).toThrow();
    });

    it("when a ping has a payload of more than 125 bytes, it throws", () => {
        expect(decodeFrame(encodeClientFrame(0x9, Buffer.alloc(125)))?.opcode).toBe(0x9);
        expect(() => decodeFrame(encodeClientFrame(0x9, Buffer.alloc(126)))).toThrow();
    });

    it("when the length of the payload is 64 bits, it throws", () => {
        expect(() => decodeFrame(Buffer.from([0x81, 0x80 | 127, 0, 0, 0, 0, 0, 1, 0, 0]))).toThrow();
    });
});

describe("encodeFrame", () => {
    it("when the payload is short, the length is in the second byte", () => {
        expect(encodeFrame(0x1, Buffer.from("abc"))).toEqual(Buffer.from([0x81, 3, 0x61, 0x62, 0x63]));
    });

    it("when the payload is 126 bytes or more, the length is in the next 2 bytes", () => {
        const frame = encodeFrame(0x1, Buffer.alloc(300));

        expect(frame.subarray(0, 4)).toEqual(Buffer.from([0x81, 126, 0x01, 0x2c]));
        expect(frame.length).toBe(4 + 300);
    });
});

describe("LivereloadServer", () => {
    let server: LivereloadServer;
    const sockets: WebSocket[] = [];

    const connect = async (pathname = "/livereload") => {
        const socket = new WebSocket(`ws://127.0.0.1:${server.port}${pathname}`);
        sockets.push(socket);
        await new Promise<void>((resolve, reject) => {
            socket.once("open", () => resolve());
            socket.once("error", reject);
        });
        return socket;
    };
    const nextMessage = (socket: WebSocket) =>
        new Promise<any>((resolve) => socket.once("message", (data) => resolve(JSON.parse(data.toString()))));
    const hello = async (socket: WebSocket) => {
        const message = nextMessage(socket);
        socket.send(JSON.stringify({ command: "hello", protocols: ["http://livereload.com/protocols/official-7"] }));
        return message;
    };

    beforeEach(async () => {
        server = new LivereloadServer();
        // 0: a free port
        await server.listen(0);
    });
    afterEach(async () => {
        sockets.splice(0).forEach((socket) => socket.terminate());
        await server.close();
    });

    it("when a client sends hello, the server answers with hello of the protocol 7", async () => {
        const socket = await connect();

        expect(await hello(socket)).toEqual({
            command: "hello",
            protocols: ["http://livereload.com/protocols/official-7"],
            serverName: "honkit"
        });
    });

    it("when files are changed, every client receives a reload message for each file", async () => {
        const first = await connect();
        const second = await connect();
        await hello(first);
        await hello(second);

        const messages = [nextMessage(first), nextMessage(second)];
        server.changed(["/book/README.md"]);

        const expected = {
            command: "reload",
            path: "/book/README.md",
            liveCSS: true,
            reloadMissingCSS: true,
            liveImg: true
        };
        expect(await Promise.all(messages)).toEqual([expected, expected]);
    });

    it("when the path of a changed file is long, the message is received", async () => {
        const socket = await connect();
        await hello(socket);
        const longPath = `/book/${"あ".repeat(200)}.md`;

        const message = nextMessage(socket);
        server.changed([longPath]);

        expect((await message).path).toBe(longPath);
    });

    it("when a client sends a ping, the server answers with a pong of the same data", async () => {
        const socket = await connect();

        const pong = new Promise<string>((resolve) => socket.once("pong", (data) => resolve(data.toString())));
        socket.ping("are you there");

        expect(await pong).toBe("are you there");
    });

    it("when a client closes the connection, the close is answered and later changes are not sent to it", async () => {
        const socket = await connect();
        await hello(socket);

        const closed = new Promise<number>((resolve) => socket.once("close", (code) => resolve(code)));
        socket.close(1000);

        expect(await closed).toBe(1000);
        // Does not throw for the closed client
        server.changed(["/book/README.md"]);
    });

    it("when a client sends text that is not JSON, the connection stays open", async () => {
        const socket = await connect();
        socket.send("not json");

        expect(await hello(socket)).toMatchObject({ command: "hello" });
    });

    it("when the path of the WebSocket is not /livereload, the connection is refused", async () => {
        await expect(connect("/other")).rejects.toThrow();
    });

    it("when /livereload.js is requested, the script for the browser is returned", async () => {
        const response = await fetch(`http://127.0.0.1:${server.port}/livereload.js?snipver=1`);

        expect(response.status).toBe(200);
        expect(response.headers.get("content-type")).toBe("application/javascript; charset=UTF-8");
        expect(await response.text()).toContain("/livereload");
    });

    it("when another path is requested, 404 is returned", async () => {
        const response = await fetch(`http://127.0.0.1:${server.port}/changed`);

        expect(response.status).toBe(404);
    });

    it("when the port is in use, listen rejects", async () => {
        const other = new LivereloadServer();

        await expect(other.listen(server.port)).rejects.toThrow(/EADDRINUSE/);
    });
});
