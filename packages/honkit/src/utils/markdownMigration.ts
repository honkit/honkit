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
const LIST_ITEM = /^(\s*(?:[-*+]|\d{1,9}[.)]))(?:([ \t]+)\S|[ \t]*$)/;
// a heading is a block of one line
const HEADING = /^ {0,3}#/;
const INDENTED = /^(?: {4}|\t)/;
// "#Title", "##Title##". "#" followed by a space (also a full-width space) is a heading in CommonMark too.
const HEADING_WITHOUT_SPACE = /^( {0,3}#{1,6})(?=[^#\s])/;
// "[text](address with spaces)" or the same for an image.
// An address with a quote, a parenthesis or an angle bracket is skipped: it may have a title, or it is already fine.
const LINK_WITH_SPACES =
    /(!?\[(?:\\.|[^[\]\\]|\[[^[\]]*\])*\]\([ \t]*)([^\s()<>"'][^()<>"']*?[ \t][^()<>"']*?[^\s()<>"'])([ \t]*\))/g;
// Inline code and template tags are not read as Markdown. They are hidden before the search.
// A template tag can be anywhere in the source and can go over several lines.
// Inline code on one line is matched in the same pass, so that "{{" in inline code does not open a template tag.
const TEMPLATE_TAG_OR_INLINE_CODE = /(`+)(?:(?!\1)[^\n])*?\1|\{%[^]*?%\}|\{\{[^]*?\}\}/g;
// Inline code can go over several lines, but only in one block (a paragraph, a list item).
const INLINE_CODE = /(`+)(?:(?!\1)[^])*?\1/g;

/**
 * Replace the matches with "x". Line breaks stay, so that the positions and the line numbers are the same.
 */
function hide(source: string, pattern: RegExp, shouldHide: (match: string) => boolean = () => true): string {
    return source.replace(pattern, (match) => (shouldHide(match) ? match.replace(/[^\r\n]/g, "x") : match));
}

function getIndentWidth(line: string): number {
    return /^[ \t]*/.exec(line)[0].replace(/\t/g, "    ").length;
}

export function findMarkdownMigrationIssues(source: string): MarkdownMigrationIssue[] {
    const issues: MarkdownMigrationIssue[] = [];
    const lines = source.split("\n");
    // template tags are hidden here, inline code is hidden block by block
    const searchableLines = hide(source, TEMPLATE_TAG_OR_INLINE_CODE, (match) => !match.startsWith("`")).split("\n");
    // lines of the current block, which are searched when the block ends
    let block: { index: number; lineStart: number; line: string }[] = [];
    const endBlock = () => {
        if (block.length === 0) {
            return;
        }
        const hidden = hide(
            block.map(({ index }) => searchableLines[index].replace(/\r$/, "")).join("\n"),
            INLINE_CODE
        );
        hidden.split("\n").forEach((searchable, blockIndex) => {
            const { index, lineStart, line } = block[blockIndex];
            searchLine(index, lineStart, line, searchable);
        });
        block = [];
    };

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
            return endBlock();
        }

        // fenced code block
        const fenceMatch = FENCE.exec(line);
        if (fence) {
            if (fenceMatch && fenceMatch[1][0] === fence[0] && fenceMatch[1].length >= fence.length) {
                fence = null;
            }
            previousIsBlank = false;
            return endBlock();
        }
        if (fenceMatch) {
            fence = fenceMatch[1];
            previousIsBlank = false;
            return endBlock();
        }

        // HTML comment over several lines
        if (inComment) {
            inComment = !line.includes("-->");
            return endBlock();
        }
        if (/^\s*<!--/.test(line) && !line.includes("-->")) {
            inComment = true;
            return endBlock();
        }

        if (line.trim() === "") {
            previousIsBlank = true;
            return endBlock();
        }

        // An indented line after an empty line is code.
        // In a list it continues the item, unless it has 4 more spaces than the text of the item.
        const isIndented = INDENTED.test(line);
        const isCodeIndented = inList ? getIndentWidth(line) >= listContentIndent + 4 : isIndented;
        if (isCodeIndented && (previousIsBlank || inIndentedCode)) {
            inIndentedCode = true;
            previousIsBlank = false;
            return endBlock();
        }
        inIndentedCode = false;
        const listItem = LIST_ITEM.exec(line);
        if (listItem) {
            inList = true;
            // The text starts after the spaces of the marker. With 5 or more spaces, it starts after one space.
            const padding = (listItem[2] ?? " ").replace(/\t/g, "    ").length;
            listContentIndent = getIndentWidth(line) + listItem[1].trimStart().length + (padding > 4 ? 1 : padding);
            endBlock();
        } else if (!isIndented && previousIsBlank) {
            inList = false;
        }
        previousIsBlank = false;

        if (HEADING.test(line)) {
            endBlock();
            block.push({ index, lineStart, line });
            endBlock();
            return;
        }
        block.push({ index, lineStart, line });
    });
    endBlock();

    function searchLine(index: number, lineStart: number, line: string, searchable: string) {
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
    }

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
