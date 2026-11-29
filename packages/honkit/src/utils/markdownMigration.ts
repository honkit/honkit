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
const LIST_ITEM = /^\s*(?:[-*+]|\d{1,9}[.)])(?:\s|$)/;
const INDENTED = /^(?: {4}|\t)/;
// "#Title", "##Title##". "#" followed by a space (also a full-width space) is a heading in CommonMark too.
const HEADING_WITHOUT_SPACE = /^( {0,3}#{1,6})(?=[^#\s])/;
// "[text](address with spaces)" or the same for an image.
// An address with a quote, a parenthesis or an angle bracket is skipped: it may have a title, or it is already fine.
const LINK_WITH_SPACES =
    /(!?\[(?:\\.|[^[\]\\]|\[[^[\]]*\])*\]\([ \t]*)([^\s()<>"'][^()<>"']*?[ \t][^()<>"']*?[^\s()<>"'])([ \t]*\))/g;
// Inline code and template tags are not read as Markdown. They are hidden before the link is searched.
const INLINE_CODE = /(`+)(?:(?!\1)[^])*?\1/g;
const TEMPLATE_TAG = /\{%[^]*?%\}|\{\{[^]*?\}\}/g;

function hide(line: string, pattern: RegExp): string {
    return line.replace(pattern, (match) => "x".repeat(match.length));
}

export function findMarkdownMigrationIssues(source: string): MarkdownMigrationIssue[] {
    const issues: MarkdownMigrationIssue[] = [];
    const lines = source.split("\n");

    let offset = 0;
    let fence: string | null = null;
    let inFrontMatter = /^---\r?$/.test(lines[0] ?? "");
    let inComment = false;
    let inList = false;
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

        // An indented line after an empty line is code, unless it continues a list.
        const isIndented = INDENTED.test(line);
        if (isIndented && !inList && (previousIsBlank || inIndentedCode)) {
            inIndentedCode = true;
            previousIsBlank = false;
            return;
        }
        inIndentedCode = false;
        if (LIST_ITEM.test(line)) {
            inList = true;
        } else if (!isIndented && previousIsBlank) {
            inList = false;
        }
        previousIsBlank = false;

        const heading = HEADING_WITHOUT_SPACE.exec(line);
        if (heading) {
            issues.push({
                kind: "heading",
                line: index + 1,
                text: line.trim(),
                // "##Title##": the closing "#" needs a space too, or CommonMark reads them as text.
                replacement: `${heading[1]} ${line.slice(heading[1].length)}`
                    .trim()
                    .replace(/([^\s#\\])(#+)$/, "$1 $2"),
                start: lineStart + line.length - line.trimStart().length,
                end: lineStart + line.trimEnd().length
            });
        }

        const searchable = hide(hide(line, INLINE_CODE), TEMPLATE_TAG);
        LINK_WITH_SPACES.lastIndex = 0;
        let link: RegExpExecArray | null;
        while ((link = LINK_WITH_SPACES.exec(searchable))) {
            const [whole, before, address, after] = link;
            const start = link.index;
            const end = start + whole.length;
            const addressStart = start + before.length;
            const originalAddress = line.slice(addressStart, addressStart + address.length);
            issues.push({
                kind: "link",
                line: index + 1,
                text: line.slice(start, end),
                replacement: `${line.slice(start, addressStart)}<${originalAddress}>${after}`,
                start: lineStart + start,
                end: lineStart + end
            });
        }
    });

    // A heading issue and a link issue can be on the same line: the heading issue covers the whole line.
    return removeCovered(issues);
}

function removeCovered(issues: MarkdownMigrationIssue[]): MarkdownMigrationIssue[] {
    const headingLines = new Map<number, MarkdownMigrationIssue>();
    for (const issue of issues) {
        if (issue.kind === "heading") {
            headingLines.set(issue.line, issue);
        }
    }
    const result: MarkdownMigrationIssue[] = [];
    for (const issue of issues) {
        const heading = headingLines.get(issue.line);
        if (issue.kind === "link" && heading) {
            // apply the change of the link inside the replacement of the heading
            heading.replacement = heading.replacement.replace(issue.text, () => issue.replacement);
            continue;
        }
        result.push(issue);
    }
    return result;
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
