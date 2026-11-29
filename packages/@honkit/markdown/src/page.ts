import { createMarked } from "./marked";

const RAW_START = "{% raw %}";
const RAW_END = "{% endraw %}";
const RAW_TAG = /^\{%-?\s*(raw|endraw)\s*-?%\}$/;

const marked = createMarked();

type MarkdownToken = {
    type: string;
    raw: string;
    tokens?: MarkdownToken[];
};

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

    const prepareBlock = (token: MarkdownToken) => {
        if (token.type === "code" && levelRaw === 0) {
            return escape(token.raw);
        }
        if ((token.type === "paragraph" || token.type === "heading") && token.tokens) {
            const inlineSource = token.tokens.map((inlineToken) => inlineToken.raw).join("");
            const start = token.raw.indexOf(inlineSource);
            const prepared = token.tokens.map(prepareInline).join("");
            // The inline tokens of marked cover the text of the block without its markers ("# " or line ends).
            if (inlineSource.length > 0 && start !== -1) {
                return token.raw.slice(0, start) + prepared + token.raw.slice(start + inlineSource.length);
            }
        }
        return token.raw;
    };

    return (marked.lexer(normalizedSource) as MarkdownToken[]).map(prepareBlock).join("");
}
