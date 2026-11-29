import { Marked } from "marked";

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
const FOOTNOTE_DEFINITION = /^ {0,3}\[\^([^\]\s]+)\]: *([^\n]*(?:\n(?!\s*\n| {0,3}\[\^)[^\n]*)*)(?:\n+|$)/;

export type TemplateToken = {
    type: "template";
    raw: string;
};

export function createMarked() {
    const marked = new Marked({
        // GitHub Flavored Markdown: tables, strikethrough, task lists and autolinks
        gfm: true
    });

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
                        tokens: this.lexer.inlineTokens(text)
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
            heading({ tokens, depth }) {
                const text = this.parser.parseInline(tokens);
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
