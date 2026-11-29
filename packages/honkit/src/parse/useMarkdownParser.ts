import resolve from "resolve";
import parsers from "../parsers";

export const LEGACY_MARKDOWN_PACKAGE = "@honkit/markdown-legacy";

let legacy = false;

/**
 * true when the book is converted by the parser of HonKit 7
 */
export function isLegacyMarkdownParser(): boolean {
    return legacy;
}

/**
 * Use the Markdown parser that the book asks for with "markdown.parser" in book.json.
 * "legacy" is the parser of HonKit 7. HonKit does not include it: it is loaded from the packages of the book.
 * One book is built at a time in a process, so the choice is kept for the whole process.
 */
export function useMarkdownParser(book): void {
    const name = book.getConfig().getValue("markdown.parser", "default");
    legacy = false;
    parsers.setMarkdownParser();
    if (name !== "legacy") {
        return;
    }

    let modulePath: string;
    try {
        modulePath = resolve.sync(LEGACY_MARKDOWN_PACKAGE, { basedir: book.getRoot() });
    } catch {
        throw new Error(
            `"markdown.parser" is "legacy" in the configuration, but "${LEGACY_MARKDOWN_PACKAGE}" is not installed in the book. ` +
                `Install it: npm install --save-dev ${LEGACY_MARKDOWN_PACKAGE}`
        );
    }
    const loaded = require(modulePath);
    parsers.setMarkdownParser(loaded.default ?? loaded);
    legacy = true;
}
