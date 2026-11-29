import path from "path";
import { findMarkdownMigrationIssues, formatMarkdownMigrationIssue } from "../utils/markdownMigration";
import { isLegacyMarkdownParser } from "./useMarkdownParser";

export const MIGRATION_GUIDE_URL = "https://honkit.netlify.app/migrate-markdown.html";

// Number of places reported since the last summary. One build runs at a time in a process.
let reported = 0;
let enabled = true;

/**
 * `honkit migrate` lists the changes itself, and turns the warnings off.
 */
export function setMarkdownMigrationReport(isEnabled: boolean): void {
    enabled = isEnabled;
}

function isMarkdown(file): boolean {
    const parser = file.getParser();
    return Boolean(parser) && parser.getName() === "markdown";
}

/**
 * Path of a file of the book, as the user can open it from the current directory
 */
export function getDisplayPath(book, file): string {
    const absolutePath = book.getContentFS().resolve(file.getPath());
    return path.relative(process.cwd(), absolutePath) || file.getPath();
}

/**
 * Warn about a link that HonKit 7 read as a link and CommonMark does not: "[text](path with space.md)".
 * The text of the link is in the page as it is written, and a page that SUMMARY.md links this way is not in the book,
 * so the build tells it. The other places that "honkit migrate" changes are valid text in CommonMark and are not reported.
 * It is called with the source of each Markdown file of the book, when the file is parsed.
 */
export function reportMarkdownMigration(book, file, content: string): void {
    // A book that chose the parser of HonKit 7 reads these links as before
    if (!enabled || isLegacyMarkdownParser() || !isMarkdown(file)) {
        return;
    }
    const issues = findMarkdownMigrationIssues(content, { emphasis: false }).filter((issue) => issue.kind === "link");
    if (issues.length === 0) {
        return;
    }
    const logger = book.getLogger();
    const displayPath = getDisplayPath(book, file);
    for (const issue of issues) {
        logger.warn.ln(formatMarkdownMigrationIssue(displayPath, issue));
    }
    reported += issues.length;
}

/**
 * Tell how to change the reported places. It is called at the end of a build.
 */
export function finishMarkdownMigrationReport(logger): void {
    if (reported === 0) {
        return;
    }
    const places = reported === 1 ? "1 link is not read as a link" : `${reported} links are not read as links`;
    const target = reported === 1 ? "it" : "them";
    reported = 0;
    logger.warn.ln(`${places}. Run "honkit migrate" to change ${target}.`);
    logger.warn.ln(`See ${MIGRATION_GUIDE_URL}`);
}
