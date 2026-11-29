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
 * Print as indented JSON to make the diff readable
 */
export function normalizeJson(content: string): string {
    return `${JSON.stringify(JSON.parse(content), null, 2)}\n`;
}
