#!/usr/bin/env node
/**
 * Benchmark `honkit build` of one book with one or more HonKit builds, such as the base and head of a pull request.
 *
 * Usage:
 *   node scripts/perf/bench.mjs --book <dir> --target base=<honkit bin> --target head=<honkit bin> \
 *     [--target-book base=<dir>] [--name <book name>] [--runs 5] [--warmup 1] [--out result.json]
 *
 * `--target-book` builds another copy of the book for a target. Use it for a book with plugins:
 * HonKit loads plugins relative to its own install, so each target needs the book from its own checkout.
 *
 * Runs of the targets alternate (base, head, base, head, ...), so a slow moment of the machine affects both.
 * Each run is a cold build: a new process with `--reload` (no page cache) and an empty output folder.
 * The time of a run is the wall-clock time of the whole process, including startup.
 *
 * After the timed runs, the script builds once more with `--profile-output` when the target supports it,
 * to show where the time goes. Profiled builds generate pages one by one, so they are not used for the timing.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { parseArgs } from "node:util";

const { values } = parseArgs({
    options: {
        book: { type: "string" },
        name: { type: "string" },
        target: { type: "string", multiple: true },
        "target-book": { type: "string", multiple: true, default: [] },
        runs: { type: "string", default: "5" },
        warmup: { type: "string", default: "1" },
        out: { type: "string" }
    }
});
if (!values.book || !values.target?.length) {
    console.error("Usage: bench.mjs --book <dir> --target <name>=<honkit bin> [--target ...] [--runs 5] [--out file]");
    process.exit(1);
}
const bookDir = path.resolve(values.book);
const runs = Number(values.runs);
const warmup = Number(values.warmup);
const splitPair = (option, value) => {
    const index = value.indexOf("=");
    if (index === -1) {
        throw new Error(`--${option} must be <name>=<path>: ${value}`);
    }
    return [value.slice(0, index), path.resolve(value.slice(index + 1))];
};
const targetBooks = new Map(values["target-book"].map((value) => splitPair("target-book", value)));
const targets = values.target.map((value) => {
    const [name, bin] = splitPair("target", value);
    return { name, bin, bookDir: targetBooks.get(name) ?? bookDir };
});
const workDir = fs.mkdtempSync(path.join(os.tmpdir(), "honkit-bench-"));

const honkit = (target, args) => {
    return spawnSync(process.execPath, [target.bin, ...args], {
        cwd: target.bookDir,
        // Users install HonKit and plugins in the node_modules of the book, where HonKit finds the plugins.
        // Here HonKit is outside the book, so point Node.js to the plugins of the book.
        env: { ...process.env, NODE_PATH: path.join(target.bookDir, "node_modules") },
        encoding: "utf-8",
        maxBuffer: 64 * 1024 * 1024
    });
};

const build = (target, extraArgs = []) => {
    const outputDir = path.join(workDir, `${target.name}-book`);
    fs.rmSync(outputDir, { recursive: true, force: true });
    const start = process.hrtime.bigint();
    const result = honkit(target, ["build", target.bookDir, outputDir, "--reload", "--log", "error", ...extraArgs]);
    const durationMs = Number(process.hrtime.bigint() - start) / 1e6;
    if (result.status !== 0) {
        console.error(result.stdout);
        console.error(result.stderr);
        throw new Error(`${target.name}: honkit build failed with exit code ${result.status}`);
    }
    return { durationMs, outputDir };
};

const countPages = (outputDir) => {
    let count = 0;
    const walk = (dir) => {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
            if (entry.isDirectory()) {
                if (entry.name !== "gitbook") walk(path.join(dir, entry.name));
            } else if (entry.name.endsWith(".html")) {
                count++;
            }
        }
    };
    walk(outputDir);
    return count;
};

const median = (list) => {
    const sorted = [...list].sort((a, b) => a - b);
    const middle = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};
const round = (value) => Math.round(value * 10) / 10;

const durations = new Map(targets.map((target) => [target.name, []]));
const htmlFiles = new Map();
for (let index = 0; index < warmup + runs; index++) {
    for (const target of targets) {
        const { durationMs, outputDir } = build(target);
        const isWarmup = index < warmup;
        if (!isWarmup) durations.get(target.name).push(durationMs);
        if (!htmlFiles.has(target.name)) htmlFiles.set(target.name, countPages(outputDir));
        console.error(
            `${target.name} ${isWarmup ? "warmup" : `run ${index - warmup + 1}`}: ${durationMs.toFixed(0)}ms`
        );
    }
}

const results = targets.map((target) => {
    const list = durations.get(target.name);
    const help = honkit(target, ["build", "--help"]);
    let profile = null;
    if (help.stdout.includes("--profile-output")) {
        const profileFile = path.join(workDir, `${target.name}-profile.json`);
        build(target, ["--profile-output", profileFile]);
        profile = JSON.parse(fs.readFileSync(profileFile, "utf-8"));
    }
    return {
        name: target.name,
        htmlFiles: htmlFiles.get(target.name),
        runsMs: list.map(round),
        medianMs: round(median(list)),
        minMs: round(Math.min(...list)),
        maxMs: round(Math.max(...list)),
        profile
    };
});

const report = {
    book: values.name ?? path.basename(bookDir),
    runs,
    node: process.version,
    cpus: os.availableParallelism(),
    targets: results
};
fs.rmSync(workDir, { recursive: true, force: true });
const json = `${JSON.stringify(report, null, 2)}\n`;
if (values.out) {
    fs.writeFileSync(values.out, json);
} else {
    process.stdout.write(json);
}
