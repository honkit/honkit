import { createMarked } from "./marked";

const RAW_START = "{% raw %}";
const RAW_END = "{% endraw %}";
const RAW_TAG = /^\{%-?\s*(raw|endraw)\s*-?%\}$/;

const marked = createMarked();

type MarkdownToken = {
    type: string;
    raw: string;
    text?: string;
    tokens?: MarkdownToken[];
};

// "<a href>" or "</a>" in the source
const HTML_LINK = /<\/?a[\s>]/i;

// "`" starts inline code, and "{%" starts a raw tag
const CAN_HAVE_CODE_OR_RAW_TAG = /`|\{%/;

/**
 * Escape a code block's content using raw blocks
 */
function escape(str: string) {
    return RAW_START + str + RAW_END;
}

/**
 * Add templating "raw" to code blocks to
 * avoid nunjucks processing their content.
 *
 * Only code blocks at the top level, and inline code directly in a paragraph or a heading
 * at the top level, are escaped. Code inside a list, a quote or an emphasis is left as it is.
 * This is the same range as @honkit/markdown-legacy.
 */
export function preparePage(src: string): string {
    const normalizedSource = src
        .replace(/\r\n|\r|␤/g, "\n")
        .replace(/\t/g, "    ")
        .replace(/ /g, " ");
    let levelRaw = 0;

    const prepareInline = (token: MarkdownToken) => {
        if (token.type === "codespan" && levelRaw === 0) {
            return escape(token.raw);
        }
        const rawTag = token.type === "template" ? RAW_TAG.exec(token.raw) : null;
        if (rawTag) {
            levelRaw = rawTag[1] === "raw" ? levelRaw + 1 : 0;
        }
        return token.raw;
    };

    // Only the blocks are read here. The inline content is read for a paragraph or a heading
    // that can have inline code or a raw tag, and not for the rest of the page:
    // the page is read as a whole again after the templating.
    // With an HTML link the whole page is read: marked does not read a URL as a link between "<a>" and "</a>",
    // also when they are in other paragraphs, and that changes what is inline code after the URL.
    const readsWholePage = HTML_LINK.test(normalizedSource);
    const lexer = new marked.Lexer(marked.defaults);
    const blocks = (
        readsWholePage ? marked.lexer(normalizedSource) : lexer.blockTokens(normalizedSource)
    ) as MarkdownToken[];
    const readInline = (token: MarkdownToken): MarkdownToken[] | null => {
        if (readsWholePage) {
            return token.tokens ?? null;
        }
        return CAN_HAVE_CODE_OR_RAW_TAG.test(token.raw)
            ? (lexer.inlineTokens(token.text ?? "") as MarkdownToken[])
            : null;
    };

    const prepareBlock = (token: MarkdownToken) => {
        if (token.type === "code" && levelRaw === 0) {
            return escape(token.raw);
        }
        const inlineTokens = token.type === "paragraph" || token.type === "heading" ? readInline(token) : null;
        if (inlineTokens) {
            const inlineSource = inlineTokens.map((inlineToken) => inlineToken.raw).join("");
            const start = token.raw.indexOf(inlineSource);
            const prepared = inlineTokens.map(prepareInline).join("");
            // The inline tokens of marked cover the text of the block without its markers ("# " or line ends).
            if (inlineSource.length > 0 && start !== -1) {
                return token.raw.slice(0, start) + prepared + token.raw.slice(start + inlineSource.length);
            }
        }
        return token.raw;
    };

    return blocks.map(prepareBlock).join("");
}
