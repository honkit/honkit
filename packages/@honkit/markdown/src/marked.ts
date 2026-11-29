import { Marked } from "marked";
import markedCjkFriendly from "marked-cjk-friendly";

const escapeReplacements: Record<string, string> = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
};

function escapeHTML(text: string) {
    return text.replace(/[&<>"']/g, (character) => escapeReplacements[character]);
}

// "{#id}" at the end of a heading sets the id of the heading, as kramed does.
const HEADING_ID = /\s*\{#([^}\s]+)\}\s*$/;

// "{% tag %}" and "{{ variable }}" are kept as they are, so that Markdown characters
// inside a template tag (such as "_" or "*") are not read as Markdown.
const TEMPLATE_START = /\{%|\{\{/;
const TEMPLATE_TAG = /^(?:\{%[\s\S]*?%\}|\{\{[\s\S]*?\}\})/;

// "[^name]" refers to a footnote and "[^name]: text" defines it, in the HTML that kramed writes.
const FOOTNOTE_REFERENCE = /^\[\^([^\]\s]+)\]/;
// A definition is one line, as in kramed. The next line starts a new block.
const FOOTNOTE_DEFINITION = /^ {0,3}\[\^([^\]\s]+)\]: *([^\n]*)(?:\n|$)/;

export type TemplateToken = {
    type: "template";
    raw: string;
};

export function createMarked() {
    const marked = new Marked({
        // GitHub Flavored Markdown: tables, strikethrough, task lists and autolinks
        gfm: true
    });

    // The only addition to CommonMark and GFM that changes how Markdown is read.
    // "**強調。**テキスト" is a strong emphasis, as in kramed. CommonMark does not read it,
    // because a punctuation character next to "**" needs a space or a punctuation character on its other side.
    // Text without spaces between words, such as Japanese, Chinese and Korean, hits this rule often.
    // https://github.com/tats-u/markdown-cjk-friendly
    marked.use(markedCjkFriendly());

    marked.use({
        extensions: [
            {
                name: "template",
                level: "inline",
                start(src: string) {
                    return src.match(TEMPLATE_START)?.index;
                },
                tokenizer(src: string) {
                    const match = TEMPLATE_TAG.exec(src);
                    if (!match) {
                        return undefined;
                    }
                    return { type: "template", raw: match[0] };
                },
                renderer(token) {
                    // A template tag is written as it is. HonKit renders templates before it converts Markdown,
                    // so a tag that is still here belongs to the output.
                    return token.raw;
                }
            },
            {
                name: "footnoteReference",
                level: "inline",
                start(src: string) {
                    return src.match(/\[\^/)?.index;
                },
                tokenizer(src: string) {
                    const match = FOOTNOTE_REFERENCE.exec(src);
                    if (!match) {
                        return undefined;
                    }
                    return { type: "footnoteReference", raw: match[0], name: match[1] };
                },
                renderer(token) {
                    const name = escapeHTML(token.name);
                    return `<sup><a href="#fn_${name}" id="reffn_${name}">${name}</a></sup>`;
                }
            },
            {
                name: "footnoteDefinition",
                level: "block",
                start(src: string) {
                    return src.match(/^ {0,3}\[\^[^\]\s]+\]:/m)?.index;
                },
                tokenizer(src: string) {
                    const match = FOOTNOTE_DEFINITION.exec(src);
                    if (!match) {
                        return undefined;
                    }
                    const text = match[2].trim();
                    return {
                        type: "footnoteDefinition",
                        raw: match[0],
                        name: match[1],
                        text,
                        // lexer.inline() reads the text after all blocks, so that a link definition
                        // below the footnote can be used in it.
                        tokens: this.lexer.inline(text)
                    };
                },
                renderer(token) {
                    const name = escapeHTML(token.name);
                    const text = this.parser.parseInline(token.tokens);
                    return (
                        `<blockquote id="fn_${name}">\n` +
                        `<sup>${name}</sup>. ${text}` +
                        `<a href="#reffn_${name}" title="Jump back to footnote [${name}] in the text."> &#8617;</a>\n` +
                        `</blockquote>\n`
                    );
                }
            }
        ],
        tokenizer: {
            // The id is taken from the source of the heading, before its text is read as Markdown.
            // Otherwise an id such as "_intro_" would be read as an emphasis.
            heading(src: string) {
                const match = this.rules.block.heading.exec(src);
                if (!match) {
                    return false;
                }
                const text = match[2].trim().replace(/(?:^|[ \t]+)#+$/, "");
                const id = HEADING_ID.exec(text);
                if (!id) {
                    // Without an id, the tokenizer of marked reads the heading.
                    return false;
                }
                return {
                    type: "heading",
                    raw: match[0].replace(/\n+$/, ""),
                    depth: match[1].length,
                    text: text.slice(0, id.index),
                    headingId: id[1],
                    tokens: this.lexer.inline(text.slice(0, id.index))
                };
            }
        },
        renderer: {
            // The class name of a code block is "lang-xxx", which themes and plugins of HonKit select on.
            code({ text, lang, escaped }) {
                const language = (lang ?? "").match(/^\S*/)?.[0];
                // Empty lines at the end of a code block are removed, as kramed does.
                const code = `${(escaped ? text : escapeHTML(text)).replace(/\n+$/, "")}\n`;
                if (!language) {
                    return `<pre><code>${code}</code></pre>\n`;
                }
                return `<pre><code class="lang-${escapeHTML(language)}">${code}</code></pre>\n`;
            },
            heading(token) {
                const { tokens, depth } = token;
                const text = this.parser.parseInline(tokens);
                const headingId = (token as { headingId?: string }).headingId;
                if (headingId) {
                    // The id is written as it is in the source, as kramed does. Only a quote would end the attribute.
                    return `<h${depth} id="${headingId.replace(/"/g, "&quot;")}">${text}</h${depth}>\n`;
                }
                // A heading that is underlined with "===" or "---" is not read by the tokenizer above.
                const match = HEADING_ID.exec(text);
                if (!match) {
                    return `<h${depth}>${text}</h${depth}>\n`;
                }
                return `<h${depth} id="${match[1]}">${text.slice(0, match.index)}</h${depth}>\n`;
            },
            // Alignment of a table cell is written as a style, as kramed does.
            tablecell({ tokens, header, align }) {
                const tag = header ? "th" : "td";
                const style = align ? ` style="text-align:${align}"` : "";
                return `<${tag}${style}>${this.parser.parseInline(tokens)}</${tag}>\n`;
            }
        }
    });

    return marked;
}
