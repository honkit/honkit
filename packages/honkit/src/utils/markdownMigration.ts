/**
 * Find Markdown that the current parser (kramed) and CommonMark read differently, in a way that readers see.
 * HonKit 8 reads Markdown by the rules of CommonMark, so these places need a change before the update.
 *
 * - "#Title": kramed reads a heading. CommonMark needs a space after "#" and reads a paragraph.
 * - "[text](path with space.md)": kramed reads a link. CommonMark reads text,
 *   because an address with spaces has to be in angle brackets.
 * - "<code>`</code>" with another backtick in the same paragraph: kramed reads the tags first.
 *   CommonMark reads the two backticks as inline code, so "</code>" becomes text and the tag is not closed.
 * - "[name]: one" and "[name]: two": kramed uses the last definition, CommonMark uses the first.
 *
 * The source is read line by line without a Markdown parser:
 * the CommonMark parser of HonKit 8 can not be loaded on every Node.js version that HonKit 7 supports.
 * The changed source has the same output with the current parser.
 */

export type MarkdownMigrationIssue = {
    kind: "heading" | "link" | "code" | "definition";
    /** line number, from 1 */
    line: number;
    /** the text that needs a change */
    text: string;
    /** the text after the change */
    replacement: string;
    /** position of `text` in the source */
    start: number;
    end: number;
    /** kind "definition": the line of the definition that the current parser uses */
    usedLine?: number;
};

const FENCE = /^ {0,3}(`{3,}|~{3,})/;
const LIST_ITEM = /^(\s*(?:[-*+]|\d{1,9}[.)]))(?:([ \t]+)\S|[ \t]*$)/;
// a heading is a block of one line
const HEADING = /^ {0,3}#/;
const INDENTED = /^(?: {4}|\t)/;
const RAW_HTML_BLOCK = /^ {0,3}<(pre|script|style|textarea)(?=[\s>]|$)/i;
// "#Title", "##Title##". "#" followed by a space (also a full-width space) is a heading in CommonMark too.
const HEADING_WITHOUT_SPACE = /^( {0,3}#{1,6})(?=[^#\s])/;
// "[text](address with spaces)" or the same for an image.
// An address with a quote, a parenthesis or an angle bracket is skipped: it may have a title, or it is already fine.
const LINK_WITH_SPACES =
    /(!?\[(?:\\.|[^[\]\\]|\[[^[\]]*\])*\]\([ \t]*)([^\s()<>"'][^()<>"']*?[ \t][^()<>"']*?[^\s()<>"'])([ \t]*\))/g;
// "<code>`</code>": a backtick as the only content of a code tag
const CODE_TAG_WITH_BACKTICK = /<code>(`+)<\/code>/g;
// "[name]: address" or "[name]: address "title"", as both parsers read it. "[^name]:" is a footnote.
// A line with other text after the address is a paragraph, not a definition.
const LINK_DEFINITION =
    /^ {0,3}\[(?!\^)((?:\\.|[^\]\\])+)\]:[ \t]*((?:<[^<>\s]+>|[^\s<>]+)(?:[ \t]+(?:"(?:\\.|[^"\\])*"|\([^()]*\)))?)[ \t]*$/;
// Inline code and template tags are not read as Markdown. They are hidden before the search.
// A template tag can be anywhere in the source and can go over several lines.
// Inline code on one line is matched in the same pass, so that "{{" in inline code does not open a template tag.
const TEMPLATE_TAG_OR_INLINE_CODE = /(`+)(?:(?!\1)[^\n])*?\1|\{%[^]*?%\}|\{\{[^]*?\}\}/g;
// Inline code can go over several lines, but only in one block (a paragraph, a list item).
const INLINE_CODE = /(`+)(?:(?!\1)[^])*?\1/g;

/**
 * Replace the matches with "x". Line breaks stay, so that the positions and the line numbers are the same.
 */
function hide(
    source: string,
    pattern: RegExp,
    shouldHide: (match: string) => boolean = () => true,
    filler = "x"
): string {
    return source.replace(pattern, (match) => (shouldHide(match) ? match.replace(/[^\r\n]/g, filler) : match));
}

// Code is hidden with a character that cannot be part of a link destination,
// so that text such as "[name]: `code`" is not read as a link definition.
const CODE_FILLER = "<";

function getIndentWidth(line: string): number {
    return /^[ \t]*/.exec(line)[0].replace(/\t/g, "    ").length;
}

type InlineChange = { kind: "link" | "code"; start: number; end: number; replacement: string };
type LinkDefinition = { name: string; target: string; index: number; lineStart: number; line: string };

/**
 * "<code>`</code>" in the text of a block, when CommonMark reads its backtick as the start of inline code.
 */
function findCodeTags(text: string): RegExpMatchArray[] {
    // The backtick is a problem only when CommonMark finds a second backtick for it in the block.
    if (text.match(/`+/g).length < 2) {
        return [];
    }
    // A tag inside of inline code ("``<code>`</code>``") is text of that code and stays.
    const codeRanges = [...hide(text, CODE_TAG_WITH_BACKTICK).matchAll(INLINE_CODE)].map((match) => [
        match.index,
        match.index + match[0].length
    ]);
    return [...text.matchAll(CODE_TAG_WITH_BACKTICK)].filter(
        (match) => !codeRanges.some(([start, end]) => start < match.index && match.index < end)
    );
}

export function findMarkdownMigrationIssues(source: string): MarkdownMigrationIssue[] {
    const issues: MarkdownMigrationIssue[] = [];
    const definitions: LinkDefinition[] = [];
    const lines = source.split("\n");
    // template tags are hidden here, inline code is hidden block by block
    const searchableLines = hide(source, TEMPLATE_TAG_OR_INLINE_CODE, (match) => !match.startsWith("`")).split("\n");
    // lines of the current block, which are searched when the block ends
    let block: { index: number; lineStart: number; line: string }[] = [];
    const endBlock = () => {
        if (block.length === 0) {
            return;
        }
        const text = block.map(({ index }) => searchableLines[index].replace(/\r$/, "")).join("\n");
        // Most blocks have no backtick or no code tag: they skip the work for them.
        const hasBacktick = text.includes("`");
        const hasCodeTag = hasBacktick && text.includes("<code>`");
        const codeTags = hasCodeTag ? findCodeTags(text) : [];
        // "<code>`</code>": the tags are hidden before inline code is searched, also when none of them is changed,
        // so that their backticks are not read as the start or the end of inline code.
        const withoutCodeTags = hasCodeTag ? hide(text, CODE_TAG_WITH_BACKTICK, undefined, CODE_FILLER) : text;
        // positions of the tags in each line
        const lineStarts: number[] = [];
        if (codeTags.length > 0) {
            text.split("\n").reduce((start, line) => {
                lineStarts.push(start);
                return start + line.length + 1;
            }, 0);
        }
        (hasBacktick ? hide(withoutCodeTags, INLINE_CODE, undefined, CODE_FILLER) : text)
            .split("\n")
            .forEach((searchable, blockIndex) => {
                const { index, lineStart, line } = block[blockIndex];
                const changes: InlineChange[] = [];
                for (const match of codeTags) {
                    const start = match.index - lineStarts[blockIndex];
                    if (start < 0 || start >= searchable.length) {
                        continue;
                    }
                    changes.push({
                        kind: "code",
                        start,
                        end: start + match[0].length,
                        // inline code with one more backtick around it: "`` ` ``"
                        replacement: `${"`".repeat(match[1].length + 1)} ${match[1]} ${"`".repeat(match[1].length + 1)}`
                    });
                }
                searchLine(index, lineStart, line, searchable, changes);
            });
        block = [];
    };

    let offset = 0;
    let fence: string | null = null;
    let inFrontMatter = /^---\r?$/.test(lines[0] ?? "");
    let inComment = false;
    let rawHtmlEnd: string | null = null;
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

        // "<pre>", "<script>" and "<style>": the lines up to the closing tag are not read as Markdown
        if (rawHtmlEnd) {
            if (line.toLowerCase().includes(rawHtmlEnd)) {
                rawHtmlEnd = null;
            }
            return endBlock();
        }
        const rawHtml = RAW_HTML_BLOCK.exec(line);
        if (rawHtml) {
            const end = `</${rawHtml[1].toLowerCase()}>`;
            rawHtmlEnd = line.toLowerCase().includes(end) ? null : end;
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

    function searchLine(index: number, lineStart: number, line: string, searchable: string, changes: InlineChange[]) {
        const definition = LINK_DEFINITION.exec(searchable);
        if (definition) {
            definitions.push({
                // CommonMark compares the names without case and with one space for each run of spaces
                name: definition[1].trim().replace(/\s+/g, " ").toLowerCase(),
                target: line.trimEnd().slice(-definition[2].length),
                index,
                lineStart,
                line
            });
            return;
        }
        // changes inside of the line, with the position in the line
        const links = changes;
        LINK_WITH_SPACES.lastIndex = 0;
        let link: RegExpExecArray | null;
        while ((link = LINK_WITH_SPACES.exec(searchable))) {
            const [whole, before, address, after] = link;
            const start = link.index;
            const addressStart = start + before.length;
            const originalAddress = line.slice(addressStart, addressStart + address.length);
            const end = start + whole.length;
            // A code tag in the text of the link is changed in the replacement of the link: two changes can not overlap.
            let linkStart = line.slice(start, addressStart);
            for (const inner of links.filter((change) => start <= change.start && change.end <= end).reverse()) {
                linkStart =
                    linkStart.slice(0, inner.start - start) + inner.replacement + linkStart.slice(inner.end - start);
                links.splice(links.indexOf(inner), 1);
            }
            links.push({
                kind: "link",
                start,
                end,
                replacement: `${linkStart}<${originalAddress}>${after}`
            });
        }

        // The hidden line is tested: "#" in a template tag over several lines is not a heading.
        const heading = HEADING_WITHOUT_SPACE.exec(searchable);
        if (heading) {
            // The heading issue covers the whole line, so the changes of its links are applied in its replacement.
            let changedLine = line;
            for (const { start, end, replacement } of [...links].sort((a, b) => b.start - a.start)) {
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

        for (const { kind, start, end, replacement } of links) {
            issues.push({
                kind,
                line: index + 1,
                text: line.slice(start, end),
                replacement,
                start: lineStart + start,
                end: lineStart + end
            });
        }
    }

    // The current parser uses the last definition of a name, CommonMark uses the first.
    // The definitions before the last are removed, so that both use the same one.
    const lastDefinitions = new Map<string, LinkDefinition>();
    for (const definition of definitions) {
        lastDefinitions.set(definition.name, definition);
    }
    // "[name]" in the source, without case. A name that only the definitions have is not used by a link.
    const countName = (name: string) => {
        const pattern = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\s+");
        return (source.match(new RegExp(`\\[\\s*${pattern}\\s*\\]`, "gi")) ?? []).length;
    };
    for (const definition of definitions) {
        const last = lastDefinitions.get(definition.name);
        if (definition === last || definition.target === last.target) {
            continue;
        }
        if (countName(definition.name) <= definitions.filter(({ name }) => name === definition.name).length) {
            continue;
        }
        const lineEnd = definition.lineStart + lines[definition.index].length;
        issues.push({
            kind: "definition",
            line: definition.index + 1,
            text: definition.line.trim(),
            replacement: "",
            start: definition.lineStart,
            // the line break is removed with the line
            end: Math.min(lineEnd + 1, source.length),
            usedLine: last.index + 1
        });
    }

    return issues.sort((a, b) => a.start - b.start);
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
    const place = `${filePath}:${issue.line} "${shorten(issue.text)}"`;
    if (issue.kind === "definition") {
        return `${place} will be used in HonKit 8 instead of the definition on line ${issue.usedLine}. Remove this line`;
    }
    const reasons = {
        heading: 'will not be a heading in HonKit 8. Add a space after "#"',
        link: "will not be a link in HonKit 8. Put the address in <...>",
        code: "will not be closed in HonKit 8, because the backtick starts inline code. Write it as inline code"
    };
    return `${place} ${reasons[issue.kind]}: "${shorten(issue.replacement)}"`;
}

function shorten(text: string): string {
    return text.length > 80 ? `${text.slice(0, 77)}...` : text;
}
