import nodeFs from "fs/promises";
import nodeFsSync from "fs";
import os from "os";
import path from "path";
import fs from "../fs";

describe("fs", () => {
    const createdPaths: string[] = [];
    let tmpDir: string;

    beforeAll(() => {
        try {
            tmpDir = nodeFsSync.realpathSync.native(os.tmpdir());
        } catch {
            tmpDir = os.tmpdir();
        }
    });

    afterEach(async () => {
        await Promise.all(createdPaths.splice(0).map((createdPath) => nodeFs.rm(createdPath, { recursive: true, force: true })));
    });

    test("tmpDir creates a temporary directory", async () => {
        const dir = await fs.tmpDir();
        createdPaths.push(dir);

        expect(path.dirname(dir)).toBe(tmpDir);
        expect(path.basename(dir).startsWith("honkit-")).toBe(true);
        await expect(nodeFs.stat(dir)).resolves.toMatchObject({ isDirectory: expect.any(Function) });
    });

    test("tmpFile creates a temporary file", async () => {
        const file = await fs.tmpFile();
        createdPaths.push(file);

        expect(path.dirname(file)).toBe(tmpDir);
        expect(path.basename(file).startsWith("honkit-")).toBe(true);
        await expect(nodeFs.stat(file)).resolves.toMatchObject({ isFile: expect.any(Function) });
    });

    test("copyDir copies a folder recursively, follows symbolic links and overwrites files", async () => {
        const dir = await fs.tmpDir();
        createdPaths.push(dir);
        const src = path.join(dir, "src");
        const dest = path.join(dir, "out", "dest");
        await nodeFs.mkdir(path.join(src, "sub"), { recursive: true });
        await nodeFs.writeFile(path.join(src, "a.txt"), "a");
        await nodeFs.writeFile(path.join(src, "sub", "b.txt"), "b");
        await nodeFs.symlink(path.join(src, "a.txt"), path.join(src, "link.txt"));
        await nodeFs.symlink(path.join(src, "missing.txt"), path.join(src, "dangling.txt"));
        await nodeFs.mkdir(dest, { recursive: true });
        await nodeFs.writeFile(path.join(dest, "a.txt"), "old");

        await fs.copyDir(src, dest, { deleteFirst: false, overwrite: true, confirm: false });

        expect(await nodeFs.readFile(path.join(dest, "a.txt"), "utf8")).toBe("a");
        expect(await nodeFs.readFile(path.join(dest, "sub", "b.txt"), "utf8")).toBe("b");
        expect((await nodeFs.lstat(path.join(dest, "link.txt"))).isSymbolicLink()).toBe(false);
        expect(await nodeFs.readFile(path.join(dest, "link.txt"), "utf8")).toBe("a");
        expect(nodeFsSync.existsSync(path.join(dest, "dangling.txt"))).toBe(false);
    });

    test("copyDir copies many files without running out of file descriptors", async () => {
        const dir = await fs.tmpDir();
        createdPaths.push(dir);
        const src = path.join(dir, "src");
        await nodeFs.mkdir(src);
        const names = Array.from({ length: 200 }, (_, i) => `file-${i}.txt`);
        for (const name of names) {
            await nodeFs.writeFile(path.join(src, name), name);
        }
        // count the copies in progress
        let running = 0;
        let maxRunning = 0;
        const track = async <T>(promise: Promise<T>) => {
            running++;
            maxRunning = Math.max(maxRunning, running);
            try {
                return await promise;
            } finally {
                running--;
            }
        };
        const createReadStream = nodeFsSync.createReadStream;
        const readStreamSpy = vi.spyOn(nodeFsSync, "createReadStream").mockImplementation(((...args: Parameters<typeof createReadStream>) => {
            const stream = createReadStream(...args);
            void track(new Promise((resolve) => stream.on("close", resolve)));
            return stream;
        }) as typeof createReadStream);

        const dest = path.join(dir, "dest");
        try {
            await fs.copyDir(src, dest);
            // the second copy overwrites every file
            await fs.copyDir(src, dest);
        } finally {
            readStreamSpy.mockRestore();
        }

        expect((await nodeFs.readdir(dest)).length).toBe(names.length);
        expect(await nodeFs.readFile(path.join(dest, "file-199.txt"), "utf8")).toBe("file-199.txt");
        expect(maxRunning).toBeGreaterThan(1);
        expect(maxRunning).toBeLessThanOrEqual(16);
        // Writing and copying 200 files took 7 seconds on a Windows runner of GitHub Actions,
        // which is longer than the default timeout of 5 seconds
    }, 30_000);

    // a new file gets the group of a setgid folder, as with the previous "cpr" (fs.copyFile would copy the group of the source)
    const otherGroup =
        process.platform === "linux" && process.getgroups
            ? process.getgroups().find((gid) => gid !== process.getegid?.())
            : undefined;
    test.skipIf(otherGroup === undefined)("copyDir gives new files the group of a setgid folder", async () => {
        const dir = await fs.tmpDir();
        createdPaths.push(dir);
        const src = path.join(dir, "src");
        const dest = path.join(dir, "dest");
        await nodeFs.mkdir(src);
        await nodeFs.writeFile(path.join(src, "style.css"), "body {}");
        await nodeFs.mkdir(dest);
        await nodeFs.chown(dest, process.getuid!(), otherGroup!);
        await nodeFs.chmod(dest, 0o2775);

        await fs.copyDir(src, dest);

        expect((await nodeFs.stat(path.join(dest, "style.css"))).gid).toBe(otherGroup);
    });

    test("copy overwrites an existing file and keeps its mode", async () => {
        const dir = await fs.tmpDir();
        createdPaths.push(dir);
        const src = path.join(dir, "src.txt");
        const dest = path.join(dir, "dest.txt");
        await nodeFs.writeFile(src, "new");
        await nodeFs.chmod(src, 0o600);
        await nodeFs.writeFile(dest, "old content");
        await nodeFs.chmod(dest, 0o664);

        await fs.copy(src, dest);

        expect(await nodeFs.readFile(dest, "utf8")).toBe("new");
        if (process.platform !== "win32") {
            expect((await nodeFs.stat(dest)).mode & 0o777).toBe(0o664);
        }
    });

    test("copyDir can copy into the same folder in parallel", async () => {
        const dir = await fs.tmpDir();
        createdPaths.push(dir);
        const sources = ["one", "two", "three"].map((name) => path.join(dir, name));
        for (const src of sources) {
            await nodeFs.mkdir(path.join(src, "shared"), { recursive: true });
            await nodeFs.writeFile(path.join(src, "shared", `${path.basename(src)}.txt`), path.basename(src));
        }
        const dest = path.join(dir, "_book", "gitbook");

        await Promise.all(sources.map((src) => fs.copyDir(src, dest)));

        expect((await nodeFs.readdir(path.join(dest, "shared"))).sort()).toEqual(["one.txt", "three.txt", "two.txt"]);
    });

    test("copy copies a file and mkdirp creates nested folders", async () => {
        const dir = await fs.tmpDir();
        createdPaths.push(dir);
        const nested = path.join(dir, "a", "b", "c");

        await fs.mkdirp(nested);
        await nodeFs.writeFile(path.join(dir, "file.txt"), "content");
        await fs.copy(path.join(dir, "file.txt"), path.join(nested, "file.txt"));

        expect(await nodeFs.readFile(path.join(nested, "file.txt"), "utf8")).toBe("content");
    });
});
