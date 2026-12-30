/**
 * Find Markdown that the current parser (kramed) and CommonMark read differently, in a way that readers see.
 * HonKit reads Markdown by the rules of CommonMark since version 8, so these places need a change.
 *
 * - "#Title": kramed reads a heading. CommonMark needs a space after "#" and reads a paragraph.
 * - "[text](path with space.md)": kramed reads a link. CommonMark reads text,
 *   because an address with spaces has to be in angle brackets.
 * - "<code>`</code>" with another backtick in the same paragraph: kramed reads the tags first.
 *   CommonMark reads the two backticks as inline code, so "</code>" becomes text and the tag is not closed.
 * - "[name]: one" and "[name]: two": kramed uses the last definition, CommonMark uses the first.
 * - "** text **": kramed reads an emphasis. CommonMark reads text,
 *   because the opening mark can not be before a space and the closing mark can not be after a space.
 *
 * And one change of HonKit 8.0.1, which only `honkit migrate` finds, because it needs the headings of other files:
 *
 * - "[text](page.md#id)": the id of a heading is made as GitHub makes it. "_" stays in the id,
 *   and the second heading with the same text gets "-1" at the end.
 *
 * The source is read line by line without a Markdown parser:
 * the CommonMark parser of HonKit 8 can not be loaded on every Node.js version that HonKit 7 supports.
 * The changed source has the same output with the current parser.
 * For an emphasis, a space moves out of the tag: readers see the same text.
 */

export type MarkdownMigrationIssue = {
    kind: "heading" | "link" | "code" | "definition" | "emphasis" | "anchor";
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

// "```js" starts a fenced code block. "```code```" on one line is inline code.
const FENCE = /^[ \t]*(`{3,}(?!.*`)|~{3,})/;
// The line that ends a fenced code block has only the fence.
const FENCE_END = /^[ \t]*(`{3,}|~{3,})[ \t]*$/;
// The text of an item can start with a no-break space, which is not a space of Markdown
const LIST_ITEM = /^([ \t]*(?:[-*+]|\d{1,9}[.)]))(?:([ \t]+)[^ \t]|[ \t]*$)/;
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
// "#id" at the end of the address of a link: "[text](page.md#id)", "[name]: page.md#id" or href="page.md#id"
const LINK_ANCHOR = /(?<=\]\([ \t]*<?|\]:[ \t]*<?|\bhref=["'])([^\s()<>"'#]*)(#[^\s()<>"'#]+)/g;
// A line of "* * *" or "___" is a thematic break
const THEMATIC_BREAK = /^ {0,3}([-*_])(?:[ \t]*\1){2,}[ \t]*$/;
// "> text": one marker of a block quote
const QUOTE_MARKER = / {0,3}>[ \t]?/y;
// The rule of kramed for a strong emphasis. It is tested before the rule for an emphasis, see findEmphasisEnd().
const STRONG = /__([^]+?)__(?!_)|\*\*([^]+?)\*\*(?!\*)/y;
const ESCAPED_CHARACTER = /\\[\\`*{}[\]()#$+\-.!_>~|]/y;
// Text where an emphasis is not searched:
// - an HTML tag and an address
// - the description of an image, which is not read as Markdown
// - "[name]" that is not followed by "(address)": the name of a link definition has to stay as it is written
// - the address and the title of a link, and the name of a definition after the text of a link
const NOT_EMPHASIS =
    /<[^<>]*>|https?:\/\/[^\s<]+|!\[[^\]]*\]|\[[^[\]]*\](?!\()|\]\((?:<[^<>]*>|[^()\s]*)(?:\s+(?:"[^"]*"|'[^']*'))?\s*\)|\]\[[^\]]*\]/y;
const STARTS_NOT_EMPHASIS = new Set(["<", "h", "!", "[", "]"]);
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

type InlineChange = { kind: "link" | "code" | "emphasis" | "anchor"; start: number; end: number; replacement: string };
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

/**
 * The markers of block quotes at the start of a line: how many there are, and the length of their text.
 * At most `limit` markers are read.
 */
function readQuoteMarkers(line: string, limit = Infinity): { depth: number; length: number } {
    let depth = 0;
    let length = 0;
    while (depth < limit) {
        QUOTE_MARKER.lastIndex = length;
        const marker = QUOTE_MARKER.exec(line);
        if (!marker) {
            break;
        }
        depth++;
        length += marker[0].length;
    }
    return { depth, length };
}

/**
 * The end of an emphasis that starts with the mark at `index`, as kramed reads it, or -1.
 * It is the rule /_((?:__|[^])+?)_\b|\*((?:\*\*|[^])+?)\*(?!\*)/ of kramed, without a regular expression:
 * the expression can take a very long time on a line with many marks.
 */
function findEmphasisEnd(text: string, index: number): number {
    const mark = text[index];
    // "*" closes when no "*" follows it, "_" closes at the end of a word
    const closes = (position: number) =>
        text[position] === mark && (mark === "*" ? text[position + 1] !== "*" : !/\w/.test(text[position + 1] ?? ""));
    // The text of the emphasis is read with two marks ("**") as one step, when they are there.
    const doubleMarks: number[] = [];
    let position = index + 1;
    while (position < text.length) {
        if (position > index + 1 && closes(position)) {
            return position + 1;
        }
        if (text[position] === mark && text[position + 1] === mark) {
            doubleMarks.push(position);
            position += 2;
        } else {
            position++;
        }
    }
    // No end is found. Then the second of two marks can be the end, and the last one is tried first.
    for (let last = doubleMarks.length - 1; last >= 0; last--) {
        if (closes(doubleMarks[last] + 1)) {
            return doubleMarks[last] + 2;
        }
    }
    return -1;
}

/**
 * "** text **" and "*text *" in a line: an emphasis of kramed that CommonMark reads as text, because of the spaces.
 * `searchable` is the line with code and template tags hidden, `offset` is the position of `searchable` in the line.
 */
function findSpacedEmphasis(line: string, searchable: string, offset: number, changes: InlineChange[]) {
    let index = 0;
    while (index < searchable.length) {
        const character = searchable[index];
        if (character === "\\") {
            ESCAPED_CHARACTER.lastIndex = index;
            index += ESCAPED_CHARACTER.test(searchable) ? 2 : 1;
            continue;
        }
        if (STARTS_NOT_EMPHASIS.has(character)) {
            NOT_EMPHASIS.lastIndex = index;
            const skipped = NOT_EMPHASIS.exec(searchable);
            if (skipped) {
                index += skipped[0].length;
                continue;
            }
        }
        if (character !== "*" && character !== "_") {
            index++;
            continue;
        }
        STRONG.lastIndex = index;
        const strong = STRONG.exec(searchable);
        const matchEnd = strong ? index + strong[0].length : findEmphasisEnd(searchable, index);
        if (matchEnd === -1) {
            index++;
            continue;
        }
        const markLength = strong ? 2 : 1;
        const inner = searchable.slice(index + markLength, matchEnd - markLength);
        const lead = /^\s*/.exec(inner)[0];
        const trail = lead.length === inner.length ? "" : /\s*$/.exec(inner)[0];
        const start = offset + index;
        const end = offset + matchEnd;
        const mark = line.slice(start, start + markLength);
        const text = line.slice(start + markLength + lead.length, end - markLength - trail.length);
        // "* **text** *": without the space, the marks would be one run of marks, which is read in another way.
        const joinsMarks = text.startsWith(mark[0]) || text.endsWith(mark[0]);
        if ((lead !== "" || trail !== "") && text !== "" && !joinsMarks) {
            // The spaces move out of the emphasis. Next to a space or at the end of the line, they are removed:
            // spaces at the start of a line can start a code block, and two spaces at the end are a line break.
            const isText = (neighbor: string | undefined) => neighbor !== undefined && !/\s/.test(neighbor);
            changes.push({
                kind: "emphasis",
                start,
                end,
                replacement: `${isText(line[start - 1]) ? lead : ""}${mark}${text}${mark}${isText(line[end]) ? trail : ""}`
            });
        } else {
            // kramed looks for an emphasis in the text of an emphasis
            findSpacedEmphasis(line, inner, start + markLength, changes);
        }
        index = matchEnd;
    }
}

export function findMarkdownMigrationIssues(
    source: string,
    {
        // The build reports links only: it does not need the search for an emphasis.
        emphasis = true,
        resolveHeadingId
    }: {
        emphasis?: boolean;
        /**
         * The new id of a heading, for the address of a link and the id that the link has.
         * Without a result, the link is not changed. `honkit migrate` gives it: the headings are in other files.
         */
        resolveHeadingId?: (address: string, id: string) => string | undefined;
    } = {}
): MarkdownMigrationIssue[] {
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
    // number of block quotes around the fenced code block
    let fenceQuoteDepth = 0;
    // column where the text of the list item with the fenced code block starts, or 0
    let fenceItemIndent = 0;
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

        // "> text": code in a block quote starts after the markers of the quote.
        // In a code block that is not in a quote, ">" is text of the code.
        // In a code block, only the markers of its quotes are read: one more ">" is text of the code.
        let quote = readQuoteMarkers(line, fence ? fenceQuoteDepth : Infinity);
        if (fence && quote.depth < fenceQuoteDepth) {
            // The quote of the code block ended, and the code block with it. A quote around it can go on.
            fence = null;
            quote = readQuoteMarkers(line);
        }
        const isQuoted = quote.depth > 0;
        const content = line.slice(quote.length);

        // fenced code block
        const indent = getIndentWidth(content);
        if (fence) {
            const end = FENCE_END.exec(content);
            if (end && end[1].startsWith(fence) && indent < fenceItemIndent + 4) {
                fence = null;
            }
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

        if (content.trim() === "") {
            previousIsBlank = true;
            return endBlock();
        }

        // A fence can have up to 3 spaces before it. In a list item, they are counted from the text of the item.
        const itemIndent = inList && !isQuoted ? listContentIndent : 0;
        const fenceMatch = indent < itemIndent + 4 ? FENCE.exec(content) : null;
        if (fenceMatch) {
            fence = fenceMatch[1];
            fenceQuoteDepth = quote.depth;
            // The fence can belong to an outer item, whose text starts before the text of the last item.
            fenceItemIndent = Math.min(itemIndent, indent);
            previousIsBlank = false;
            return endBlock();
        }

        // An indented line after an empty line is code.
        // In a list it continues the item, unless it has 4 more spaces than the text of the item.
        const isIndented = INDENTED.test(content);
        const isCodeIndented = inList && !isQuoted ? getIndentWidth(line) >= listContentIndent + 4 : isIndented;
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
            // "- ```js": the code block starts on the line of the marker
            const itemFence = padding > 4 ? null : FENCE.exec(line.slice(listItem[1].length));
            if (itemFence) {
                fence = itemFence[1];
                fenceQuoteDepth = 0;
                fenceItemIndent = listContentIndent;
                previousIsBlank = false;
                return;
            }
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

    // "[text](page.md#old-id)": the id of a heading that HonKit 8.0.0 and before made in another way
    function findAnchors(line: string, searchable: string, changes: InlineChange[]) {
        if (!resolveHeadingId || !searchable.includes("#")) {
            return;
        }
        LINK_ANCHOR.lastIndex = 0;
        let anchor: RegExpExecArray | null;
        while ((anchor = LINK_ANCHOR.exec(searchable))) {
            const start = anchor.index + anchor[1].length;
            const end = start + anchor[2].length;
            const address = line.slice(anchor.index, start);
            const id = line.slice(start + 1, end);
            const newId = resolveHeadingId(safeDecode(address), safeDecode(id));
            if (newId === undefined || changes.some((change) => start < change.end && change.start < end)) {
                // A link with another change is searched again after that change.
                continue;
            }
            // The id is written as the link wrote it: with percent-encoding or without.
            changes.push({
                kind: "anchor",
                start,
                end,
                replacement: `#${/%[0-9a-f]{2}/i.test(id) ? encodeURI(newId) : newId}`
            });
        }
    }

    function searchLine(index: number, lineStart: number, line: string, searchable: string, changes: InlineChange[]) {
        const definition = LINK_DEFINITION.exec(searchable);
        if (definition) {
            const anchors: InlineChange[] = [];
            findAnchors(line, searchable, anchors);
            for (const { kind, start, end, replacement } of anchors) {
                issues.push({
                    kind,
                    line: index + 1,
                    text: line.slice(start, end),
                    replacement,
                    start: lineStart + start,
                    end: lineStart + end
                });
            }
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

        findAnchors(line, searchable, links);

        // An emphasis with a link or a code tag that is changed in it is found after that change, in the next search.
        if (emphasis && /[*_]/.test(searchable) && !THEMATIC_BREAK.test(searchable)) {
            const marker = LIST_ITEM.exec(searchable);
            const textStart = marker ? marker[1].length : 0;
            const found: InlineChange[] = [];
            findSpacedEmphasis(line, searchable.slice(textStart), textStart, found);
            links.push(
                ...found.filter(({ start, end }) => !links.some((change) => start < change.end && change.start < end))
            );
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

    // A definition that is removed has no other change: two changes can not overlap.
    const removed = issues.filter((issue) => issue.kind === "definition");
    return issues
        .filter(
            (issue) =>
                issue.kind === "definition" ||
                !removed.some((definition) => definition.start <= issue.start && issue.end <= definition.end)
        )
        .sort((a, b) => a.start - b.start);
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
        return `${place} is used in CommonMark instead of the definition on line ${issue.usedLine}. Remove this line`;
    }
    const reasons = {
        heading: 'is not a heading in CommonMark. Add a space after "#"',
        link: "is not a link in CommonMark. Put the address in <...>",
        code: "is not closed in CommonMark, because the backtick starts inline code. Write it as inline code",
        emphasis: "is not an emphasis in CommonMark, because of the space inside of the marks. Move the space out",
        anchor: "was the id of a heading before HonKit 8.0.1. Use the new id of the heading"
    };
    return `${place} ${reasons[issue.kind]}: "${shorten(issue.replacement)}"`;
}

function safeDecode(text: string): string {
    try {
        return decodeURIComponent(text);
    } catch {
        return text;
    }
}

function shorten(text: string): string {
    return text.length > 80 ? `${text.slice(0, 77)}...` : text;
}
