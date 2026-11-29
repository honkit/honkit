/**
 * Normalizers for the files that `honkit build` writes.
 * They replace only the values that differ between builds:
 * the HonKit version, the build time and the modified time of the source file.
 */

const PAGE_CONTEXT_PATTERN = /(<script type="application\/json" id="honkit-page-context">)([\s\S]*?)(<\/script>)/;

type PageContext = {
    file?: { mtime?: string };
    gitbook?: { version?: string; time?: string };
};

/**
 * The page context is the state that the theme and the plugins read in a browser.
 * It is written as one line of JSON, so print it as indented JSON to make the diff readable.
 */
function normalizePageContext(json: string): string {
    const context: PageContext = JSON.parse(json);
    if (context.file?.mtime !== undefined) {
        context.file.mtime = "<MTIME>";
    }
    if (context.gitbook?.version !== undefined) {
        context.gitbook.version = "<VERSION>";
    }
    if (context.gitbook?.time !== undefined) {
        context.gitbook.time = "<TIME>";
    }
    return `\n${JSON.stringify(context, null, 2)}\n`;
}

export function normalizeHtml(content: string): string {
    return content
        .replace(/(<meta name="generator" content="HonKit )[^"]*(">)/g, "$1<VERSION>$2")
        .replace(PAGE_CONTEXT_PATTERN, (_all, open: string, json: string, close: string) => {
            return `${open}${normalizePageContext(json)}${close}`;
        });
}

/**
 * The keys of the objects that hold the HonKit version and the build time.
 * The json format writes both `gitbook` and `honkit` for compatibility with GitBook.
 */
const VERSION_OBJECT_KEYS = new Set(["gitbook", "honkit"]);

/**
 * Replace the values that differ between builds in a JSON value of the json format.
 * - `mtime` of every file (SUMMARY.md, README.md, the page)
 * - `version` and `time` of `gitbook` and `honkit`
 * The other values, such as the `version` of the json format itself, are kept.
 *
 * The keys of every object are sorted. The order of arrays is kept.
 * The pages are rendered in parallel, so the key order of `search_index.json` changes between builds.
 * The key order of a JSON object has no meaning, so it is not a part of the snapshot.
 */
function normalizeJsonValue(value: unknown, parentKey?: string): unknown {
    if (Array.isArray(value)) {
        return value.map((item) => normalizeJsonValue(item));
    }
    if (value === null || typeof value !== "object") {
        return value;
    }
    const result: Record<string, unknown> = {};
    for (const key of Object.keys(value).sort()) {
        const child = (value as Record<string, unknown>)[key];
        if (key === "mtime" && typeof child === "string") {
            result[key] = "<MTIME>";
        } else if (parentKey !== undefined && VERSION_OBJECT_KEYS.has(parentKey) && key === "version") {
            result[key] = "<VERSION>";
        } else if (parentKey !== undefined && VERSION_OBJECT_KEYS.has(parentKey) && key === "time") {
            result[key] = "<TIME>";
        } else {
            result[key] = normalizeJsonValue(child, key);
        }
    }
    return result;
}

/**
 * Print as indented JSON with sorted keys to make the diff readable
 */
export function normalizeJson(content: string): string {
    return `${JSON.stringify(normalizeJsonValue(JSON.parse(content)), null, 2)}\n`;
}
