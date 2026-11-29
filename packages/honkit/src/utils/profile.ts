import Promise from "./promise";

/**
 * Build profiler for `honkit build --profile`.
 *
 * It records how long each part of a build takes, grouped by category:
 *
 * - phase: steps of the build pipeline (parse, prepare, generate, hooks)
 * - hook: each plugin hook call, named "<plugin> <hook>"
 * - page: rendering time of each page (content + theme layout)
 * - render: rendering split into "content" (Markdown + templating) and "layout" (theme)
 * - helper: theme helpers such as getPageByPath, which can be called many times per page
 *
 * When the profiler is disabled, every function returns the original value without wrapping it,
 * so a normal build does not pay for profiling.
 *
 * Pages are generated concurrently, so the time of an async section is wall-clock time
 * and can include time spent waiting for other pages.
 */

export type ProfileCategory = "phase" | "hook" | "page" | "render" | "helper";

export type ProfileEntry = {
    name: string;
    count: number;
    totalMs: number;
    minMs: number;
    maxMs: number;
};

export type ProfileReport = {
    /** Format version of this report. Increase it when the shape changes. */
    version: 1;
    honkitVersion: string;
    nodeVersion: string;
    /** Time from the process start to the end of the build */
    totalMs: number;
    /** Time from the process start to the start of the build command (loading modules) */
    startupMs: number;
    cpu: { userMs: number; systemMs: number };
    /** Peak resident set size in MB */
    maxRssMB: number;
    pageCount: number;
    phases: ProfileEntry[];
    hooks: ProfileEntry[];
    render: ProfileEntry[];
    helpers: ProfileEntry[];
    /** All pages, slowest first */
    pages: ProfileEntry[];
};

let enabled = false;
let buildStartedAt = 0;
let entries = createEntries();

function createEntries(): Record<ProfileCategory, Map<string, ProfileEntry>> {
    return {
        phase: new Map(),
        hook: new Map(),
        page: new Map(),
        render: new Map(),
        helper: new Map()
    };
}

function now(): number {
    return performance.now();
}

/**
 * Start profiling.
 * Call it at the start of a build command.
 */
export function enableProfile(): void {
    enabled = true;
    buildStartedAt = now();
    entries = createEntries();
}

export function disableProfile(): void {
    enabled = false;
}

export function isProfileEnabled(): boolean {
    return enabled;
}

/**
 * Add a duration to an entry
 */
export function recordProfile(category: ProfileCategory, name: string, durationMs: number): void {
    if (!enabled) {
        return;
    }
    const map = entries[category];
    const entry = map.get(name);
    if (entry) {
        entry.count++;
        entry.totalMs += durationMs;
        entry.minMs = Math.min(entry.minMs, durationMs);
        entry.maxMs = Math.max(entry.maxMs, durationMs);
    } else {
        map.set(name, {
            name,
            count: 1,
            totalMs: durationMs,
            minMs: durationMs,
            maxMs: durationMs
        });
    }
}

/**
 * Measure a function that may return a promise.
 * The duration ends when the returned promise settles.
 */
export function profileAsync<T>(category: ProfileCategory, name: string, fn: () => T): T {
    if (!enabled) {
        return fn();
    }
    const start = now();
    let result: T;
    try {
        result = fn();
    } catch (error) {
        recordProfile(category, name, now() - start);
        throw error;
    }
    if (result && typeof (result as unknown as PromiseLike<unknown>).then === "function") {
        // Keep the HonKit promise methods (fail, fin, ...) for callers
        return Promise(result as unknown as PromiseLike<unknown>).fin(() => {
            recordProfile(category, name, now() - start);
        }) as unknown as T;
    }
    recordProfile(category, name, now() - start);
    return result;
}

/**
 * Measure a synchronous function
 */
export function profileSync<T>(category: ProfileCategory, name: string, fn: () => T): T {
    if (!enabled) {
        return fn();
    }
    const start = now();
    try {
        return fn();
    } finally {
        recordProfile(category, name, now() - start);
    }
}

/**
 * Return the name of a page in the profile.
 * Pages of a language book are prefixed with the language, because the books share file names.
 */
export function getProfilePageName(
    book: { isLanguageBook(): boolean; getLanguage(): string },
    filePath: string
): string {
    return book.isLanguageBook() ? `${book.getLanguage()}/${filePath}` : filePath;
}

/**
 * Measure a rendering step of a page.
 * The duration is added to the "render" entry of the step and to the "page" entry of the page.
 */
export function profilePageStep<T>(pagePath: string, step: string, fn: () => T): T {
    if (!enabled) {
        return fn();
    }
    const start = now();
    const done = () => {
        const duration = now() - start;
        recordProfile("render", step, duration);
        recordProfile("page", pagePath, duration);
    };
    let result: T;
    try {
        result = fn();
    } catch (error) {
        done();
        throw error;
    }
    if (result && typeof (result as unknown as PromiseLike<unknown>).then === "function") {
        return Promise(result as unknown as PromiseLike<unknown>).fin(done) as unknown as T;
    }
    done();
    return result;
}

/**
 * Return a function that measures each call of `fn`
 */
export function profileFunction<F extends (...args: any[]) => any>(category: ProfileCategory, name: string, fn: F): F {
    if (!enabled) {
        return fn;
    }
    return function (this: unknown, ...args: Parameters<F>) {
        return profileSync(category, name, () => fn.apply(this, args));
    } as F;
}

const byTotalDesc = (a: ProfileEntry, b: ProfileEntry) => b.totalMs - a.totalMs;
const round = (value: number) => Math.round(value * 100) / 100;
const roundEntry = (entry: ProfileEntry): ProfileEntry => ({
    name: entry.name,
    count: entry.count,
    totalMs: round(entry.totalMs),
    minMs: round(entry.minMs),
    maxMs: round(entry.maxMs)
});

/**
 * Create a report of the recorded entries
 */
export function getProfileReport(): ProfileReport {
    const pkg = require("../../package.json");
    const cpu = process.cpuUsage();
    const toList = (category: ProfileCategory, sort: boolean) => {
        const list = Array.from(entries[category].values());
        return (sort ? list.sort(byTotalDesc) : list).map(roundEntry);
    };
    return {
        version: 1,
        honkitVersion: pkg.version,
        nodeVersion: process.version,
        totalMs: round(now()),
        startupMs: round(buildStartedAt),
        cpu: { userMs: round(cpu.user / 1000), systemMs: round(cpu.system / 1000) },
        // maxRSS is in kilobytes
        maxRssMB: round(process.resourceUsage().maxRSS / 1024),
        pageCount: entries.page.size,
        // phases keep the order they ran in
        phases: toList("phase", false),
        hooks: toList("hook", true),
        render: toList("render", true),
        helpers: toList("helper", true),
        pages: toList("page", true)
    };
}

function formatMs(ms: number): string {
    return ms.toFixed(2);
}

function formatTable(headers: string[], rows: string[][]): string {
    const widths = headers.map((header, index) => {
        return Math.max(header.length, ...rows.map((row) => row[index].length));
    });
    // Right-align numbers, left-align the last (name) column
    const formatRow = (row: string[]) =>
        row
            .map((cell, index) =>
                index === row.length - 1 ? cell.padEnd(widths[index]) : cell.padStart(widths[index])
            )
            .join("  ")
            .trimEnd();
    return [formatRow(headers), widths.map((width) => "-".repeat(width)).join("  "), ...rows.map(formatRow)].join("\n");
}

/**
 * Format a report as plain-text tables
 */
export function formatProfileReport(report: ProfileReport, { top = 10 }: { top?: number } = {}): string {
    const buildMs = report.totalMs - report.startupMs;
    const percent = (ms: number) => (buildMs > 0 ? ((ms * 100) / buildMs).toFixed(1) : "0.0");
    const sections: string[] = [];
    sections.push(
        `honkit profile: ${formatMs(report.totalMs)}ms total, ${formatMs(report.startupMs)}ms startup, ` +
            `${report.pageCount} pages, cpu user ${formatMs(report.cpu.userMs)}ms / system ${formatMs(
                report.cpu.systemMs
            )}ms, max RSS ${report.maxRssMB.toFixed(1)}MB`
    );
    const entryTable = (title: string, list: ProfileEntry[], withPercent: boolean, limit = top) => {
        if (list.length === 0) {
            return;
        }
        const shown = list.slice(0, limit);
        const label = list.length > shown.length ? `${title} (top ${shown.length} of ${list.length})` : title;
        const headers = withPercent ? ["Time(ms)", "%", "Count", label] : ["Time(ms)", "Count", "Max(ms)", label];
        const rows = shown.map((entry) =>
            withPercent
                ? [formatMs(entry.totalMs), percent(entry.totalMs), String(entry.count), entry.name]
                : [formatMs(entry.totalMs), String(entry.count), formatMs(entry.maxMs), entry.name]
        );
        sections.push(formatTable(headers, rows));
    };
    // Show every phase in the order they ran
    entryTable("Phase", report.phases, true, Infinity);
    entryTable("Render", report.render, true);
    entryTable("Helper", report.helpers, false);
    entryTable("Hook", report.hooks, false);
    entryTable("Page", report.pages, false);
    return sections.join("\n\n");
}

/**
 * Reset all entries. Used by tests.
 */
export function resetProfile(): void {
    entries = createEntries();
    buildStartedAt = now();
}
