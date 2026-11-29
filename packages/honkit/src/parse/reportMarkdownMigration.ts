import path from "path";
import { findMarkdownMigrationIssues, formatMarkdownMigrationIssue } from "../utils/markdownMigration";

export const MIGRATION_GUIDE_URL = "https://honkit.netlify.app/migrate-markdown.html";

// Number of places reported since the last summary. One build runs at a time in a process.
let reported = 0;
let enabled = true;

/**
 * `honkit migrate` lists the places itself, and turns the warnings off.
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
 * Warn about Markdown that HonKit 8 reads differently.
 * It is called with the source of each Markdown file of the book, when the file is parsed.
 */
export function reportMarkdownMigration(book, file, content: string): void {
    if (!enabled || !isMarkdown(file)) {
        return;
    }
    const issues = findMarkdownMigrationIssues(content);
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
    const places = reported === 1 ? "1 place needs" : `${reported} places need`;
    reported = 0;
    logger.warn.ln(`${places} a change before HonKit 8. Run "honkit migrate --fix" to change them.`);
    logger.warn.ln(`See ${MIGRATION_GUIDE_URL}`);
}
