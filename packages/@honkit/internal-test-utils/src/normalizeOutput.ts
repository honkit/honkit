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
 * Sort the keys of every object. The order of arrays is kept.
 */
function sortKeys(value: unknown): unknown {
    if (Array.isArray(value)) {
        return value.map(sortKeys);
    }
    if (value !== null && typeof value === "object") {
        return Object.fromEntries(
            Object.keys(value)
                .sort()
                .map((key) => [key, sortKeys((value as Record<string, unknown>)[key])])
        );
    }
    return value;
}

/**
 * Print as indented JSON with sorted keys to make the diff readable.
 * The pages are rendered in parallel, so the key order of `search_index.json` changes between builds.
 * The key order of a JSON object has no meaning, so it is not a part of the snapshot.
 */
export function normalizeJson(content: string): string {
    return `${JSON.stringify(sortKeys(JSON.parse(content)), null, 2)}\n`;
}
