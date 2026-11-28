import fs from "fs";
import http from "http";
import net from "net";
import os from "os";
import path from "path";
import Server, { addSlashToPathname, parseRequestURL } from "../server";


describe("addSlashToPathname", () => {
    test("should add trailing slash to pathname", () => {
        expect(addSlashToPathname("/path/to/dir")).toBe("/path/to/dir/");
    });

    test("should preserve query string", () => {
        expect(addSlashToPathname("/path/to/dir?q=1")).toBe("/path/to/dir/?q=1");
    });

    test("should preserve hash", () => {
        expect(addSlashToPathname("/path/to/dir#section")).toBe("/path/to/dir/#section");
    });

    test("should preserve both query string and hash", () => {
        expect(addSlashToPathname("/path/to/dir?q=1#section")).toBe("/path/to/dir/?q=1#section");
    });

    test("should collapse leading slashes instead of returning a redirect to another host", () => {
        expect(addSlashToPathname("//example.com/dir")).toBe("/example.com/dir/");
    });
});

describe("parseRequestURL", () => {
    test("should return pathname without query string", () => {
        expect(parseRequestURL("/path/to/file.html?q=1")?.pathname).toBe("/path/to/file.html");
    });

    test("should not read the first segment after a double slash as a host name", () => {
        expect(parseRequestURL("//docs/index.html")?.pathname).toBe("//docs/index.html");
    });

    test("should parse a request target with only slashes", () => {
        expect(parseRequestURL("//")?.pathname).toBe("//");
    });

    test("should parse an absolute-form request target", () => {
        expect(parseRequestURL("http://example.com/docs?q=1")?.pathname).toBe("/docs");
    });

    test("should return undefined when the request target can not be parsed", () => {
        expect(parseRequestURL("http://[")).toBeUndefined();
        expect(parseRequestURL("*")).toBeUndefined();
    });
});

describe("Server", () => {
    let server: Server;
    let dir: string;
    let port: number;

    // Send the request target as it is: http.get() and fetch() normalize it before sending
    function request(requestTarget: string): Promise<{ status: number; location?: string }> {
        return new Promise((resolve, reject) => {
            const req = http.request({ host: "127.0.0.1", port, path: requestTarget, agent: false }, (res) => {
                res.resume();
                res.on("end", () => resolve({ status: res.statusCode, location: res.headers.location }));
            });
            req.on("error", reject);
            req.end();
        });
    }

    function findFreePort(): Promise<number> {
        return new Promise((resolve, reject) => {
            const probe = net.createServer();
            probe.on("error", reject);
            probe.listen(0, "127.0.0.1", () => {
                const address = probe.address() as net.AddressInfo;
                probe.close(() => resolve(address.port));
            });
        });
    }

    beforeAll(async () => {
        dir = fs.mkdtempSync(path.join(os.tmpdir(), "honkit-server-"));
        fs.mkdirSync(path.join(dir, "docs"));
        fs.writeFileSync(path.join(dir, "index.html"), "root");
        fs.writeFileSync(path.join(dir, "docs", "index.html"), "docs");
        port = await findFreePort();
        server = new Server();
        await server.start(dir, port);
    });

    afterAll(async () => {
        await server.stop();
        fs.rmSync(dir, { recursive: true, force: true });
    });

    test("should serve a file", async () => {
        expect(await request("/docs/index.html?q=1")).toMatchObject({ status: 200 });
    });

    test("should redirect a directory to its trailing slash URL", async () => {
        expect(await request("/docs?q=1")).toEqual({ status: 301, location: "/docs/?q=1" });
    });

    test("should keep serving when the request target has only slashes", async () => {
        expect(await request("//")).toMatchObject({ status: 200 });
        expect(await request("/index.html")).toMatchObject({ status: 200 });
    });

    test("should not redirect to another host when the request target starts with a double slash", async () => {
        expect(await request("//docs")).toEqual({ status: 301, location: "/docs/" });
    });
});
