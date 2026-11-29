/**
 * Find Markdown that the current parser (kramed) and CommonMark read differently, in a way that readers see.
 * HonKit 8 reads Markdown by the rules of CommonMark, so these places need a change before the update.
 *
 * - "#Title": kramed reads a heading. CommonMark needs a space after "#" and reads a paragraph.
 * - "[text](path with space.md)": kramed reads a link. CommonMark reads text,
 *   because an address with spaces has to be in angle brackets.
 *
 * The source is read line by line without a Markdown parser:
 * the CommonMark parser of HonKit 8 can not be loaded on every Node.js version that HonKit 7 supports.
 * The changed source has the same output with the current parser.
 */

export type MarkdownMigrationIssue = {
    kind: "heading" | "link";
    /** line number, from 1 */
    line: number;
    /** the text that needs a change */
    text: string;
    /** the text after the change */
    replacement: string;
    /** position of `text` in the source */
    start: number;
    end: number;
};

const FENCE = /^ {0,3}(`{3,}|~{3,})/;
const LIST_ITEM = /^(\s*(?:[-*+]|\d{1,9}[.)]))(?:\s|$)/;
const INDENTED = /^(?: {4}|\t)/;
// "#Title", "##Title##". "#" followed by a space (also a full-width space) is a heading in CommonMark too.
const HEADING_WITHOUT_SPACE = /^( {0,3}#{1,6})(?=[^#\s])/;
// "[text](address with spaces)" or the same for an image.
// An address with a quote, a parenthesis or an angle bracket is skipped: it may have a title, or it is already fine.
const LINK_WITH_SPACES =
    /(!?\[(?:\\.|[^[\]\\]|\[[^[\]]*\])*\]\([ \t]*)([^\s()<>"'][^()<>"']*?[ \t][^()<>"']*?[^\s()<>"'])([ \t]*\))/g;
// Inline code and template tags are not read as Markdown. They are hidden in the whole source before the search,
// because both can go over several lines. Inline code ends at an empty line at the latest.
const INLINE_CODE = /(`+)(?:(?!\1)(?!\n[ \t]*\r?\n)[^])*?\1/g;
const TEMPLATE_TAG = /\{%[^]*?%\}|\{\{[^]*?\}\}/g;

/**
 * Replace the matches with "x". Line breaks stay, so that the positions and the line numbers are the same.
 */
function hide(source: string, pattern: RegExp): string {
    return source.replace(pattern, (match) => match.replace(/[^\r\n]/g, "x"));
}

function getIndentWidth(line: string): number {
    return /^[ \t]*/.exec(line)[0].replace(/\t/g, "    ").length;
}

export function findMarkdownMigrationIssues(source: string): MarkdownMigrationIssue[] {
    const issues: MarkdownMigrationIssue[] = [];
    const lines = source.split("\n");
    const searchableLines = hide(hide(source, TEMPLATE_TAG), INLINE_CODE).split("\n");

    let offset = 0;
    let fence: string | null = null;
    let inFrontMatter = /^---\r?$/.test(lines[0] ?? "");
    let inComment = false;
    let inList = false;
    // column where the text of the last list item starts
    let listContentIndent = 0;
    let inIndentedCode = false;
    let previousIsBlank = true;

    lines.forEach((rawLine, index) => {
        const lineStart = offset;
        offset += rawLine.length + 1;
        const line = rawLine.replace(/\r$/, "");

        if (inFrontMatter) {
            if (index > 0 && /^(?:---|\.\.\.)\s*$/.test(line)) {
                inFrontMatter = false;
            }
            return;
        }

        // fenced code block
        const fenceMatch = FENCE.exec(line);
        if (fence) {
            if (fenceMatch && fenceMatch[1][0] === fence[0] && fenceMatch[1].length >= fence.length) {
                fence = null;
            }
            previousIsBlank = false;
            return;
        }
        if (fenceMatch) {
            fence = fenceMatch[1];
            previousIsBlank = false;
            return;
        }

        // HTML comment over several lines
        if (inComment) {
            inComment = !line.includes("-->");
            return;
        }
        if (/^\s*<!--/.test(line) && !line.includes("-->")) {
            inComment = true;
            return;
        }

        if (line.trim() === "") {
            previousIsBlank = true;
            return;
        }

        // An indented line after an empty line is code.
        // In a list it continues the item, unless it has 4 more spaces than the text of the item.
        const isIndented = INDENTED.test(line);
        const isCodeIndented = inList ? getIndentWidth(line) >= listContentIndent + 4 : isIndented;
        if (isCodeIndented && (previousIsBlank || inIndentedCode)) {
            inIndentedCode = true;
            previousIsBlank = false;
            return;
        }
        inIndentedCode = false;
        const listItem = LIST_ITEM.exec(line);
        if (listItem) {
            inList = true;
            listContentIndent = getIndentWidth(line) + listItem[1].trimStart().length + 1;
        } else if (!isIndented && previousIsBlank) {
            inList = false;
        }
        previousIsBlank = false;

        const searchable = (searchableLines[index] ?? "").replace(/\r$/, "");

        // links of the line, with the position in the line
        const links: { start: number; end: number; replacement: string }[] = [];
        LINK_WITH_SPACES.lastIndex = 0;
        let link: RegExpExecArray | null;
        while ((link = LINK_WITH_SPACES.exec(searchable))) {
            const [whole, before, address, after] = link;
            const start = link.index;
            const addressStart = start + before.length;
            const originalAddress = line.slice(addressStart, addressStart + address.length);
            links.push({
                start,
                end: start + whole.length,
                replacement: `${line.slice(start, addressStart)}<${originalAddress}>${after}`
            });
        }

        // The hidden line is tested: "#" in a template tag over several lines is not a heading.
        const heading = HEADING_WITHOUT_SPACE.exec(searchable);
        if (heading) {
            // The heading issue covers the whole line, so the changes of its links are applied in its replacement.
            let changedLine = line;
            for (const { start, end, replacement } of [...links].reverse()) {
                changedLine = changedLine.slice(0, start) + replacement + changedLine.slice(end);
            }
            issues.push({
                kind: "heading",
                line: index + 1,
                text: line.trim(),
                // "##Title##": the closing "#" needs a space too, or CommonMark reads them as text.
                replacement: `${heading[1]} ${changedLine.slice(heading[1].length)}`
                    .trim()
                    .replace(/([^\s#\\])(#+)$/, "$1 $2"),
                start: lineStart + line.length - line.trimStart().length,
                end: lineStart + line.trimEnd().length
            });
            return;
        }

        for (const { start, end, replacement } of links) {
            issues.push({
                kind: "link",
                line: index + 1,
                text: line.slice(start, end),
                replacement,
                start: lineStart + start,
                end: lineStart + end
            });
        }
    });

    return issues;
}

/**
 * Apply the changes of the issues to the source.
 */
export function applyMarkdownMigration(source: string, issues: MarkdownMigrationIssue[]): string {
    let result = source;
    for (const issue of [...issues].sort((a, b) => b.start - a.start)) {
        result = result.slice(0, issue.start) + issue.replacement + result.slice(issue.end);
    }
    return result;
}

export function formatMarkdownMigrationIssue(filePath: string, issue: MarkdownMigrationIssue): string {
    const reason =
        issue.kind === "heading"
            ? 'will not be a heading in HonKit 8. Add a space after "#"'
            : "will not be a link in HonKit 8. Put the address in <...>";
    return `${filePath}:${issue.line} "${shorten(issue.text)}" ${reason}: "${shorten(issue.replacement)}"`;
}

function shorten(text: string): string {
    return text.length > 80 ? `${text.slice(0, 77)}...` : text;
}
