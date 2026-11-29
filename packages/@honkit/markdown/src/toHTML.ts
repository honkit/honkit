import { createMarked } from "./marked";

const marked = createMarked();

/**
 * Convert Markdown block to HTML
 */
function convertMdToHTMLBlock(src: string): string {
    return marked.parse(src, { async: false });
}

/**
 * Convert Markdown inline to HTML
 */
function convertMdToHTMLInline(src: string): string {
    return marked.parseInline(src, { async: false });
}

export default {
    block: convertMdToHTMLBlock,
    inline: convertMdToHTMLInline
};
