#!/usr/bin/env node
/**
 * Format results of bench.mjs as Markdown, comparing a base target with a head target.
 *
 * Usage: node scripts/perf/report.mjs [--base base] [--head head] result.json [result.json ...]
 */
import fs from "node:fs";
import { parseArgs } from "node:util";

const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
        base: { type: "string", default: "base" },
        head: { type: "string", default: "head" }
    }
});

// A change smaller than this is treated as noise of the CI machine
const NOISE_RATIO = 0.05;
const NOISE_MS = 50;

const formatMs = (ms) => (Math.abs(ms) >= 1000 ? `${(ms / 1000).toFixed(2)}s` : `${ms.toFixed(0)}ms`);
const formatDiff = (base, head) => {
    if (base === undefined || head === undefined) return "-";
    const diff = head - base;
    const ratio = base === 0 ? 0 : diff / base;
    const sign = diff > 0 ? "+" : "";
    const isNoise = Math.abs(ratio) < NOISE_RATIO || Math.abs(diff) < NOISE_MS;
    const mark = isNoise ? "" : diff > 0 ? " :warning:" : " :rocket:";
    return `${sign}${formatMs(diff)} (${sign}${(ratio * 100).toFixed(1)}%)${mark}`;
};
const escapeCell = (text) => String(text).replace(/\\/g, "\\\\").replace(/\|/g, "\\|");

const entryTable = (title, baseList, headList, { top = 10, counts = false } = {}) => {
    const baseMap = new Map((baseList ?? []).map((entry) => [entry.name, entry]));
    const names = (headList ?? []).map((entry) => entry.name);
    for (const entry of baseList ?? []) if (!names.includes(entry.name)) names.push(entry.name);
    if (names.length === 0) return "";
    const headMap = new Map((headList ?? []).map((entry) => [entry.name, entry]));
    const rows = names.slice(0, top).map((name) => {
        const base = baseMap.get(name);
        const head = headMap.get(name);
        const cells = [
            escapeCell(name),
            base ? formatMs(base.totalMs) : "-",
            head ? formatMs(head.totalMs) : "-",
            formatDiff(base?.totalMs, head?.totalMs)
        ];
        if (counts) cells.push(base ? String(base.count) : "-", head ? String(head.count) : "-");
        return `| ${cells.join(" | ")} |`;
    });
    const headers = [title, values.base, values.head, "diff"];
    if (counts) headers.push(`${values.base} calls`, `${values.head} calls`);
    return [
        `| ${headers.join(" | ")} |`,
        `| ${headers.map((_, index) => (index === 0 ? "---" : "---:")).join(" | ")} |`,
        ...rows
    ].join("\n");
};

const sections = [];
for (const file of positionals) {
    const result = JSON.parse(fs.readFileSync(file, "utf-8"));
    const base = result.targets.find((target) => target.name === values.base);
    const head = result.targets.find((target) => target.name === values.head);
    const lines = [];
    const baseFiles = base?.htmlFiles;
    const headFiles = head?.htmlFiles;
    lines.push(`### ${result.book} (${headFiles ?? baseFiles} HTML files)`);
    lines.push("");
    if (baseFiles !== undefined && headFiles !== undefined && baseFiles !== headFiles) {
        lines.push(
            `> [!NOTE]\n> ${values.base} builds ${baseFiles} HTML files and ${values.head} builds ${headFiles}. ` +
                "The books differ, so the time difference is not only from HonKit."
        );
        lines.push("");
    }
    lines.push(`| | ${values.base} | ${values.head} | diff |`);
    lines.push("| --- | ---: | ---: | ---: |");
    lines.push(
        `| median of ${result.runs} builds | ${base ? formatMs(base.medianMs) : "-"} | ${
            head ? formatMs(head.medianMs) : "-"
        } | ${formatDiff(base?.medianMs, head?.medianMs)} |`
    );
    lines.push(
        `| min | ${base ? formatMs(base.minMs) : "-"} | ${head ? formatMs(head.minMs) : "-"} | ${formatDiff(
            base?.minMs,
            head?.minMs
        )} |`
    );
    const baseProfile = base?.profile;
    const headProfile = head?.profile;
    if (baseProfile || headProfile) {
        lines.push(
            `| max RSS (profiled build) | ${baseProfile ? `${baseProfile.maxRssMB.toFixed(0)}MB` : "-"} | ${
                headProfile ? `${headProfile.maxRssMB.toFixed(0)}MB` : "-"
            } | |`
        );
    }
    lines.push("");
    if (baseProfile || headProfile) {
        const details = [
            entryTable("Phase", baseProfile?.phases, headProfile?.phases, { top: Infinity }),
            entryTable("Render step", baseProfile?.render, headProfile?.render),
            entryTable("Theme helper", baseProfile?.helpers, headProfile?.helpers, { counts: true }),
            entryTable("Plugin hook", baseProfile?.hooks, headProfile?.hooks, { counts: true }),
            entryTable("Page (slowest in head)", baseProfile?.pages, headProfile?.pages, { top: 5 })
        ].filter(Boolean);
        lines.push("<details><summary>Profile (one build with <code>--profile</code>)</summary>");
        lines.push("");
        if (!baseProfile) {
            lines.push(`${values.base} does not support \`--profile\`, so only ${values.head} is shown.`);
            lines.push("");
        }
        lines.push(details.join("\n\n"));
        lines.push("");
        lines.push("</details>");
        lines.push("");
    }
    sections.push(lines.join("\n"));
}

const context = (() => {
    const first = positionals[0] && JSON.parse(fs.readFileSync(positionals[0], "utf-8"));
    return first ? `Node.js ${first.node}, ${first.cpus} CPUs. ` : "";
})();
process.stdout.write(
    `## Build performance\n\n${sections.join("\n")}\n` +
        `${context}Each build is a cold \`honkit build --reload\` in a new process. ` +
        `:warning: / :rocket: mark changes over ${NOISE_RATIO * 100}% and ${NOISE_MS}ms. ` +
        `CI machines are noisy, so check a large change locally with \`honkit build --profile\`.\n`
);
