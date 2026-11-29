// Check that HonKit works in the form that is published to npm.
//
// In this workspace, a package can load a devDependency and a file that is not in `files`,
// so the tests pass even if the published package would not work.
// This script packs every public package, installs the tarballs into an empty project,
// builds a book with the installed `honkit` command, and starts `honkit serve`.
//
// The project is installed with pnpm without hoisting, so each package can load
// only the dependencies that its own package.json declares.
// With a flat node_modules, a missing dependency is often found by accident
// because another package depends on it.
//
// Usage: pnpm run build && node scripts/packed/test-packed.mjs
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const integrationDir = path.join(rootDir, "packages/honkit/src/__tests__/integration");
const bookDir = path.join(integrationDir, "__fixtures__/basic");
const expectedFileList = path.join(integrationDir, "__snapshots__/basic/__files__.txt");

const isWindows = process.platform === "win32";
const run = (command, args, options = {}) => {
    console.log(`$ ${command} ${args.join(" ")}`);
    // npm and pnpm are .cmd files on Windows, which need a shell
    return execFileSync(command, args, { encoding: "utf-8", shell: isWindows, ...options });
};

const listFiles = (baseDir) => {
    const results = [];
    const walk = (dir) => {
        for (const dirent of fs.readdirSync(dir, { withFileTypes: true })) {
            const filePath = path.join(dir, dirent.name);
            if (dirent.isDirectory()) {
                walk(filePath);
            } else {
                results.push(path.relative(baseDir, filePath).split(path.sep).join("/"));
            }
        }
    };
    walk(baseDir);
    return results.sort();
};

const getFreePort = () =>
    new Promise((resolve, reject) => {
        const server = net.createServer();
        server.on("error", reject);
        server.listen(0, () => {
            const { port } = server.address();
            server.close(() => resolve(port));
        });
    });

const tmpDir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "honkit-packed-")));
const tarballDir = path.join(tmpDir, "tarballs");
const projectDir = path.join(tmpDir, "project");
const outputDir = path.join(tmpDir, "_book");
fs.mkdirSync(tarballDir);
fs.mkdirSync(projectDir);

try {
    // 1. Pack every public package of the workspace
    const workspacePackages = JSON.parse(run("pnpm", ["ls", "-r", "--depth", "-1", "--json"], { cwd: rootDir }));
    const tarballs = {};
    for (const pkg of workspacePackages.filter((pkg) => !pkg.private)) {
        const before = new Set(fs.readdirSync(tarballDir));
        run("pnpm", ["pack", "--pack-destination", tarballDir], { cwd: pkg.path });
        const created = fs.readdirSync(tarballDir).filter((fileName) => !before.has(fileName));
        assert.equal(created.length, 1, `pnpm pack should create one tarball for ${pkg.name}`);
        tarballs[pkg.name] = `file:${path.join(tarballDir, created[0])}`;
    }
    assert.ok(tarballs.honkit, "honkit should be packed");

    // 2. Install honkit from the tarball into an empty project.
    // `overrides` makes pnpm use the local tarballs for the @honkit/* dependencies instead of the registry.
    const { honkit, ...overrides } = tarballs;
    fs.writeFileSync(
        path.join(projectDir, "package.json"),
        JSON.stringify(
            { name: "honkit-packed-test", private: true, dependencies: { honkit }, pnpm: { overrides } },
            null,
            2
        )
    );
    run("pnpm", ["install", "--prod", "--ignore-workspace", "--config.hoist=false"], {
        cwd: projectDir,
        stdio: "inherit"
    });

    // 3. Run the installed command
    const honkitBin = path.join(projectDir, "node_modules/honkit/bin/honkit.js");
    const expectedVersion = JSON.parse(
        fs.readFileSync(path.join(rootDir, "packages/honkit/package.json"), "utf-8")
    ).version;
    const version = run(process.execPath, [honkitBin, "--version"], { cwd: projectDir, shell: false }).trim();
    assert.equal(version, expectedVersion, "honkit --version should print the version of the package");

    run(process.execPath, [honkitBin, "build", bookDir, outputDir], {
        cwd: projectDir,
        shell: false,
        stdio: "inherit"
    });

    // 4. The build writes the same files as the build of the workspace
    const expectedFiles = fs.readFileSync(expectedFileList, "utf-8").trim().split(/\r?\n/);
    assert.deepEqual(
        listFiles(outputDir),
        expectedFiles,
        "the packed honkit should write the same files as the snapshot"
    );
    const html = fs.readFileSync(path.join(outputDir, "index.html"), "utf-8");
    assert.match(html, /<h1 id="introduction">Introduction<\/h1>/, "index.html should have the rendered page");

    // 5. `honkit serve` loads the built-in livereload plugin, which is a folder of the honkit package
    // and not a dependency. `honkit build` does not load it.
    const [port, lrport] = [await getFreePort(), await getFreePort()];
    console.log(`$ honkit serve --port=${port} --lrport=${lrport}`);
    const serve = spawn(
        process.execPath,
        [honkitBin, "serve", bookDir, path.join(tmpDir, "_serve"), `--port=${port}`, `--lrport=${lrport}`],
        { cwd: projectDir, stdio: ["ignore", "pipe", "pipe"] }
    );
    const exited = new Promise((resolve) => serve.once("exit", resolve));
    try {
        await new Promise((resolve, reject) => {
            let logs = "";
            const onData = (chunk) => {
                logs += chunk.toString();
                if (logs.includes("Serving book on")) {
                    resolve();
                }
            };
            serve.stdout.on("data", onData);
            serve.stderr.on("data", onData);
            exited.then(() => reject(new Error(`honkit serve exited before it served the book.\n${logs}`)));
        });
        const pluginScript = await fetch(`http://127.0.0.1:${port}/gitbook/gitbook-plugin-livereload/plugin.js`);
        assert.equal(pluginScript.status, 200, "the page of honkit serve should have the livereload script");
        const livereloadScript = await fetch(`http://127.0.0.1:${lrport}/livereload.js`);
        assert.equal(livereloadScript.status, 200, "the livereload server should return its script");
    } finally {
        serve.kill();
        await exited;
    }

    console.log(`\nOK: honkit ${version} works when it is installed from the packed tarballs`);
} finally {
    // Windows may keep a file locked for a moment after `honkit serve` exited
    fs.rmSync(tmpDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
}
