// Build public books that use HonKit with the HonKit of this workspace, and report
// build time, warnings, errors, output differences and browser errors.
// It is a regression check for changes that unit tests and fixture books do not cover,
// such as third-party plugins, large books and multilingual books.
//
// Usage (from the repository root, after `pnpm install && pnpm run build`):
//   node e2e/real-world/run.mjs                      # build every book with this workspace
//   node e2e/real-world/run.mjs --book js-primer     # build one book (repeatable)
//   node e2e/real-world/run.mjs --baseline           # also build with the honkit version the book installs, and compare
//   node e2e/real-world/run.mjs --browser            # also open sample pages in Chromium and collect errors
//
// The books, their dependencies and the outputs are kept in e2e/.real-world/ (ignored by git).
// Book dependencies are installed with --ignore-scripts, because they are third-party code.
import { spawn, spawnSync } from "node:child_process";
import {
    existsSync,
    mkdirSync,
    readFileSync,
    readdirSync,
    rmSync,
    statSync,
    symlinkSync,
    writeFileSync
} from "node:fs";
import path from "node:path";
import { parseArgs, stripVTControlCharacters } from "node:util";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const e2eDir = path.resolve(scriptDir, "..");
const repoDir = path.resolve(e2eDir, "..");
const workspaceHonkitBin = path.join(repoDir, "packages/honkit/bin/honkit.js");

const { values: options } = parseArgs({
    options: {
        book: { type: "string", multiple: true },
        baseline: { type: "boolean", default: false },
        browser: { type: "boolean", default: false },
        "work-dir": { type: "string", default: path.join(e2eDir, ".real-world") },
        "skip-install": { type: "boolean", default: false },
        timeout: { type: "string", default: "1800" },
        repeat: { type: "string", default: "1" }
    }
});

const workDir = path.resolve(options["work-dir"]);
const buildTimeoutMs = Number(options.timeout) * 1000;
const repeat = Math.max(1, Number(options.repeat));
const { books: allBooks } = JSON.parse(readFileSync(path.join(scriptDir, "books.json"), "utf8"));
const books = options.book ? allBooks.filter((book) => options.book.includes(book.name)) : allBooks;
if (options.book && books.length !== options.book.length) {
    const known = allBooks.map((book) => book.name).join(", ");
    throw new Error(`Unknown book in --book ${options.book.join(", ")}. Known books: ${known}`);
}
if (!existsSync(path.join(repoDir, "packages/honkit/lib"))) {
    throw new Error("packages/honkit/lib is missing. Run `pnpm run build` first.");
}

const run = (command, args, cwd) => {
    // npm is a .cmd script on Windows, which can be started only through a shell.
    // The arguments come from books.json and this script, not from user input.
    const result = spawnSync(command, args, {
        cwd,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
        shell: process.platform === "win32"
    });
    if (result.error) {
        throw result.error;
    }
    if (result.status !== 0) {
        throw new Error(`${command} ${args.join(" ")} failed in ${cwd}\n${result.stdout}\n${result.stderr}`);
    }
    return result.stdout;
};

// Fetch only the pinned commit. Re-runs reuse the checkout when it is already at that commit.
const checkout = (book, bookDir) => {
    if (existsSync(path.join(bookDir, ".git"))) {
        const head = run("git", ["rev-parse", "HEAD"], bookDir).trim();
        if (head === book.commit) {
            return;
        }
    } else {
        mkdirSync(bookDir, { recursive: true });
        run("git", ["init", "--quiet"], bookDir);
        run("git", ["remote", "add", "origin", book.repository], bookDir);
    }
    run("git", ["fetch", "--quiet", "--depth", "1", "origin", book.commit], bookDir);
    run("git", ["checkout", "--quiet", "--force", "FETCH_HEAD"], bookDir);
};

const install = (book, bookDir) => {
    if (book.packageJson) {
        writeFileSync(path.join(bookDir, "package.json"), JSON.stringify(book.packageJson, null, 2));
    }
    const [command, ...args] = book.install;
    run(command, [...args, "--ignore-scripts", "--no-audit", "--no-fund"], bookDir);
    // Some GitBook plugins declare `engines.gitbook` such as "3.*", and HonKit 4+ refuses to load them
    // because it compares the range with its own version. Widen the range so that the rest of the book is still checked.
    for (const name of book.relaxEngines ?? []) {
        const packageJsonPath = path.join(bookDir, "node_modules", name, "package.json");
        const packageJson = JSON.parse(readFileSync(packageJsonPath, "utf8"));
        packageJson.engines = { ...packageJson.engines, gitbook: "*" };
        writeFileSync(packageJsonPath, JSON.stringify(packageJson, null, 2));
    }
};

// The book's node_modules also has the dependencies of the HonKit version it installs, such as an old
// gitbook-plugin-lunr. A user who upgrades HonKit would not have them, and HonKit resolves
// gitbook-plugin-* before its own @honkit/* plugins, so hide them from the workspace HonKit.
// Build a directory of links to the book's packages, without the ones that only the book's HonKit needs.
const createPluginPath = (bookDir, linkDir) => {
    const nodeModules = path.join(bookDir, "node_modules");
    const readJson = (file) => JSON.parse(readFileSync(file, "utf8"));
    const bookPackage = readJson(path.join(bookDir, "package.json"));
    const declared = new Set(
        Object.keys({
            ...bookPackage.dependencies,
            ...bookPackage.devDependencies,
            ...bookPackage.optionalDependencies
        })
    );
    const honkitPackagePath = path.join(nodeModules, "honkit/package.json");
    const hidden = existsSync(honkitPackagePath)
        ? Object.keys(readJson(honkitPackagePath).dependencies ?? {}).filter((name) => !declared.has(name))
        : [];
    rmSync(linkDir, { recursive: true, force: true });
    mkdirSync(linkDir, { recursive: true });
    const names = readdirSync(nodeModules).flatMap((name) =>
        name.startsWith("@") ? readdirSync(path.join(nodeModules, name)).map((child) => `${name}/${child}`) : [name]
    );
    for (const name of names) {
        if (name.startsWith(".") || name === "honkit" || hidden.includes(name)) continue;
        mkdirSync(path.dirname(path.join(linkDir, name)), { recursive: true });
        symlinkSync(path.join(nodeModules, name), path.join(linkDir, name), "junction");
    }
    return { linkDir, hidden };
};

// HonKit logs "warn: ..." and "error: ...". Node.js prints "(node:123) Warning: ...".
// Plugins sometimes print their own lines, such as "[33mwarn[39m: ...", which stripVTControlCharacters turns into "warn: ...".
const parseLog = (log) => {
    const lines = stripVTControlCharacters(log).split("\n");
    const unique = (list) => [...new Set(list)];
    return {
        warnings: unique(lines.filter((line) => /^\s*warn:/i.test(line)).map((line) => line.trim())),
        errors: unique(lines.filter((line) => /^\s*error:/i.test(line)).map((line) => line.trim())),
        nodeWarnings: unique(
            lines
                .filter((line) => /^\(node:\d+\) \S*Warning:/.test(line))
                .map((line) => line.replace(/^\(node:\d+\) /, ""))
        )
    };
};

// Build time of a large book varies a lot between runs on shared machines, so --repeat builds
// several times and reports the median. The output and the log are the ones of the last build.
const buildRepeatedly = async (times, ...args) => {
    const results = [];
    for (let i = 0; i < times; i++) {
        const result = await build(...args);
        results.push(result);
        if (result.exitCode !== 0) break;
    }
    const durations = results.map((result) => result.durationMs).sort((a, b) => a - b);
    return { ...results.at(-1), durationMs: durations[Math.floor((durations.length - 1) / 2)], durationsMs: durations };
};

const build = (honkitBin, bookDir, outputDir, env) =>
    new Promise((resolve) => {
        rmSync(outputDir, { recursive: true, force: true });
        // The log is written next to the output, even when HonKit fails before it creates the output directory
        mkdirSync(path.dirname(outputDir), { recursive: true });
        const startedAt = performance.now();
        const child = spawn(process.execPath, [honkitBin, "build", ".", outputDir], {
            cwd: bookDir,
            env: { ...process.env, ...env },
            stdio: ["ignore", "pipe", "pipe"]
        });
        let log = "";
        child.stdout.on("data", (chunk) => (log += chunk));
        child.stderr.on("data", (chunk) => (log += chunk));
        const timer = setTimeout(() => child.kill("SIGKILL"), buildTimeoutMs);
        child.on("close", (code, signal) => {
            clearTimeout(timer);
            const durationMs = Math.round(performance.now() - startedAt);
            writeFileSync(`${outputDir}.log`, log);
            resolve({
                exitCode: code,
                signal,
                durationMs,
                log: `${outputDir}.log`,
                ...parseLog(log),
                ...summarizeOutput(outputDir)
            });
        });
    });

const listFiles = (dir, base = dir) => {
    if (!existsSync(dir)) {
        return [];
    }
    return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const fullPath = path.join(dir, entry.name);
        return entry.isDirectory() ? listFiles(fullPath, base) : [path.relative(base, fullPath)];
    });
};

const summarizeOutput = (outputDir) => {
    const files = listFiles(outputDir);
    const bytes = files.reduce((total, file) => total + statSync(path.join(outputDir, file)).size, 0);
    return { files: files.length, htmlFiles: files.filter((file) => file.endsWith(".html")).length, bytes };
};

// Remove values that change on every build or between HonKit versions without changing what readers see.
const normalizeHtml = (html) =>
    html
        .replace(/<meta name="generator" content="[^"]*">/g, "")
        .replace(/"(time|mtime)":"[^"]*"/g, '"$1":""')
        .replace(/"version":"\d+\.\d+\.\d+[^"]*"/g, '"version":""')
        .replace(/\?v=[\w.-]+/g, "")
        .replace(/\s+/g, " ");

const compareOutputs = (baselineDir, candidateDir) => {
    const baselineFiles = new Set(listFiles(baselineDir));
    const candidateFiles = new Set(listFiles(candidateDir));
    const onlyInBaseline = [...baselineFiles].filter((file) => !candidateFiles.has(file)).sort();
    const onlyInCandidate = [...candidateFiles].filter((file) => !baselineFiles.has(file)).sort();
    const changedHtml = [...candidateFiles]
        .filter((file) => file.endsWith(".html") && baselineFiles.has(file))
        .filter((file) => {
            const before = normalizeHtml(readFileSync(path.join(baselineDir, file), "utf8"));
            const after = normalizeHtml(readFileSync(path.join(candidateDir, file), "utf8"));
            return before !== after;
        })
        .sort();
    return { onlyInBaseline, onlyInCandidate, changedHtml };
};

const startServer = (rootDir, port) =>
    new Promise((resolve, reject) => {
        const server = spawn(process.execPath, [path.join(e2eDir, "scripts/serve-static.mjs")], {
            env: { ...process.env, ROOT_DIR: rootDir, PORT: String(port) },
            stdio: ["ignore", "pipe", "inherit"]
        });
        server.stdout.once("data", () => resolve(server));
        server.once("error", reject);
        server.once("exit", (code, signal) => {
            reject(new Error(`Static server on port ${port} exited before it was ready (${signal ?? code})`));
        });
    });

// Open the sample pages and collect what a reader would notice: uncaught errors,
// console errors and failed same-origin requests. Requests to other hosts are blocked.
const checkInBrowser = async (browser, outputDir, pages, port, screenshotDir) => {
    const server = await startServer(outputDir, port);
    const base = `http://localhost:${port}/`;
    const results = [];
    try {
        for (const pagePath of pages) {
            const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
            await context.route("**/*", (route) =>
                route.request().url().startsWith(base) ? route.continue() : route.abort()
            );
            const page = await context.newPage();
            const problems = [];
            page.on("pageerror", (error) => problems.push(`pageerror: ${error.message}`));
            page.on("console", (message) => {
                if (message.type() === "error" && !message.text().startsWith("Failed to load resource")) {
                    problems.push(`console.error: ${message.text()}`);
                }
            });
            page.on("response", (response) => {
                if (response.url().startsWith(base) && response.status() >= 400) {
                    problems.push(`HTTP ${response.status()}: ${response.url().slice(base.length - 1)}`);
                }
            });
            const response = await page.goto(base + pagePath, { waitUntil: "load" });
            await page.waitForLoadState("networkidle").catch(() => {});
            const title = await page.title();
            // Screenshots are for a person to compare the workspace output with the baseline output
            const screenshot = path.join(screenshotDir, `${pagePath.replace(/[\\/]/g, "_")}.png`);
            await page.screenshot({ path: screenshot, fullPage: false });
            results.push({ page: pagePath, status: response?.status(), title, problems: [...new Set(problems)] });
            await context.close();
        }
    } finally {
        server.kill();
    }
    return results;
};

const formatBytes = (bytes) => `${(bytes / 1024 / 1024).toFixed(1)} MB`;
const formatSeconds = (ms) => `${(ms / 1000).toFixed(1)}s`;

const toMarkdown = (report) => {
    const lines = [
        `# Real-world books`,
        "",
        `HonKit: ${report.honkit.version} (${report.honkit.commit}), Node.js ${report.node}, ${report.date}`,
        "",
        "| Book | Baseline | Build (workspace) | Build (baseline) | HTML | Warnings | Errors | Changed HTML | Browser problems |",
        "| --- | --- | --- | --- | --- | --- | --- | --- | --- |"
    ];
    for (const result of report.books) {
        const { candidate, baseline, diff } = result;
        const status = (build) =>
            !build
                ? "-"
                : build.exitCode === 0
                  ? formatSeconds(build.durationMs)
                  : `failed (${build.signal ?? build.exitCode})`;
        const browserProblems = (checks) =>
            checks ? checks.reduce((total, check) => total + check.problems.length, 0) : "-";
        lines.push(
            [
                "",
                result.name,
                result.baselineVersion ?? "-",
                status(candidate),
                status(baseline),
                candidate ? `${candidate.htmlFiles} (${formatBytes(candidate.bytes)})` : "-",
                candidate ? candidate.warnings.length + candidate.nodeWarnings.length : "-",
                candidate ? candidate.errors.length : "-",
                diff
                    ? `${diff.changedHtml.length} (+${diff.onlyInCandidate.length} / -${diff.onlyInBaseline.length} files)`
                    : "-",
                `${browserProblems(result.browser?.candidate)} / baseline ${browserProblems(result.browser?.baseline)}`,
                ""
            ]
                .join(" | ")
                .trim()
        );
    }
    for (const result of report.books) {
        lines.push("", `## ${result.name}`, "", `- ${result.repository}/tree/${result.commit}`);
        if (result.error) {
            lines.push(`- Setup failed: ${result.error}`);
            continue;
        }
        if (result.hiddenPackages?.length) {
            // Only plugins matter to the reader of the report; the other hidden packages are libraries
            const plugins = result.hiddenPackages.filter((name) => /plugin/.test(name));
            if (plugins.length) lines.push(`- Plugins not visible to the workspace HonKit: ${plugins.join(", ")}`);
        }
        const messages = [...result.candidate.warnings, ...result.candidate.nodeWarnings, ...result.candidate.errors];
        lines.push(...messages.map((message) => `- \`\` ${message} \`\``));
        if (result.diff) {
            const examples = (list) => list.slice(0, 5).join(", ") + (list.length > 5 ? `, ... (${list.length})` : "");
            if (result.diff.changedHtml.length) lines.push(`- Changed HTML: ${examples(result.diff.changedHtml)}`);
            if (result.diff.onlyInCandidate.length)
                lines.push(`- Only in workspace output: ${examples(result.diff.onlyInCandidate)}`);
            if (result.diff.onlyInBaseline.length)
                lines.push(`- Only in baseline output: ${examples(result.diff.onlyInBaseline)}`);
        }
        for (const check of result.browser?.candidate ?? []) {
            for (const problem of check.problems) lines.push(`- Browser (${check.page}): ${problem}`);
        }
    }
    return lines.join("\n") + "\n";
};

const honkitVersion = JSON.parse(readFileSync(path.join(repoDir, "packages/honkit/package.json"), "utf8")).version;
const report = {
    date: new Date().toISOString(),
    node: process.version,
    honkit: { version: honkitVersion, commit: run("git", ["rev-parse", "--short", "HEAD"], repoDir).trim() },
    books: []
};

const main = async () => {
    const browser = options.browser ? await (await import("@playwright/test")).chromium.launch() : null;
    let port = 4300;
    try {
        for (const book of books) {
            const bookDir = path.join(workDir, "books", book.name);
            const outputDir = path.join(workDir, "output", book.name);
            const result = { name: book.name, repository: book.repository, commit: book.commit };
            report.books.push(result);
            console.error(`[${book.name}] checkout and install`);
            try {
                checkout(book, bookDir);
                if (!options["skip-install"] || !existsSync(path.join(bookDir, "node_modules"))) {
                    install(book, bookDir);
                }
            } catch (error) {
                result.error = error.message.split("\n")[0];
                continue;
            }
            const bookHonkit = path.join(bookDir, "node_modules/honkit");
            result.baselineVersion = existsSync(bookHonkit)
                ? JSON.parse(readFileSync(path.join(bookHonkit, "package.json"), "utf8")).version
                : undefined;
            // HonKit resolves plugins from its own location. NODE_PATH lets the workspace HonKit
            // find the plugins installed in the book, as an installed HonKit would.
            const pluginPath = createPluginPath(bookDir, path.join(workDir, "plugin-path", book.name));
            result.hiddenPackages = pluginPath.hidden;
            console.error(`[${book.name}] build with workspace HonKit ${honkitVersion}`);
            result.candidate = await buildRepeatedly(
                repeat,
                workspaceHonkitBin,
                bookDir,
                path.join(outputDir, "candidate"),
                {
                    NODE_PATH: pluginPath.linkDir
                }
            );
            if (options.baseline && result.baselineVersion) {
                console.error(`[${book.name}] build with baseline HonKit ${result.baselineVersion}`);
                result.baseline = await buildRepeatedly(
                    repeat,
                    path.join(bookHonkit, "bin/honkit.js"),
                    bookDir,
                    path.join(outputDir, "baseline"),
                    {}
                );
                result.diff = compareOutputs(path.join(outputDir, "baseline"), path.join(outputDir, "candidate"));
            }
            if (browser) {
                console.error(`[${book.name}] check pages in Chromium`);
                const candidateDir = path.join(outputDir, "candidate");
                result.browser = {
                    candidate: await checkInBrowser(
                        browser,
                        candidateDir,
                        book.pages,
                        port++,
                        `${candidateDir}-screenshots`
                    )
                };
                if (result.baseline) {
                    const baselineDir = path.join(outputDir, "baseline");
                    result.browser.baseline = await checkInBrowser(
                        browser,
                        baselineDir,
                        book.pages,
                        port++,
                        `${baselineDir}-screenshots`
                    );
                }
            }
        }
    } finally {
        await browser?.close();
    }

    mkdirSync(workDir, { recursive: true });
    writeFileSync(path.join(workDir, "report.json"), JSON.stringify(report, null, 2));
    const markdown = toMarkdown(report);
    writeFileSync(path.join(workDir, "report.md"), markdown);
    console.log(markdown);

    // Fail when a book cannot be built with the workspace HonKit, or when the browser finds a problem
    // that the baseline output does not have.
    const failed = report.books.filter((result) => {
        if (result.error || result.candidate?.exitCode !== 0) return true;
        // Compare page by page, so that an error that starts on another page is not hidden by the baseline
        const knownByPage = new Map(
            (result.browser?.baseline ?? []).map((check) => [check.page, new Set(check.problems)])
        );
        return (result.browser?.candidate ?? []).some((check) => {
            const known = knownByPage.get(check.page);
            return check.problems.some((problem) => !known?.has(problem));
        });
    });
    if (failed.length) {
        console.error(`Failed: ${failed.map((result) => result.name).join(", ")}`);
        process.exitCode = 1;
    }
};

main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});
