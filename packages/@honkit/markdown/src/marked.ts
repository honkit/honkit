import { Marked, Renderer } from "marked";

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

// A character reference that is already written in the source is not escaped again.
function escapeAttribute(text: string) {
    return text
        .replace(/&(?!(?:#\d{1,7}|#[Xx][a-fA-F0-9]{1,6}|\w+);)/g, "&amp;")
        .replace(/[<>"']/g, (character) => escapeReplacements[character]);
}

// "[text](path with space.md)": kramed reads a link whose address has spaces, and SUMMARY.md files rely on it.
// The text can hold one level of brackets, and a title in double quotes can follow the address.
// An address without a space, or with a quote or a parenthesis, is left to marked.
const LINK_WITH_SPACES =
    /^(!?)\[((?:\\.|[^[\]\\\n]|\[[^[\]\n]*\])*)\]\([ \t]*([^\s()<>"'][^()<>"'\n]*?[ \t][^()<>"'\n]*?[^\s()<>"'])(?:[ \t]+"([^"\n]*)")?[ \t]*\)/;

// The default renderer of marked writes this address, and the address of the source replaces it.
const ADDRESS_PLACEHOLDER = "honkit-address-placeholder";

// "**text**" with no "*" inside.
const STRONG = /^\*\*([^\s*](?:[^*\n]*[^\s*])?)\*\*(?!\*)/;
const PUNCTUATION = /[\p{P}\p{S}]/u;
const WHITESPACE = /\s/;

function lastCharacter(text: string) {
    return Array.from(text).pop() ?? "";
}

function firstCharacter(text: string) {
    return Array.from(text)[0] ?? "";
}

/**
 * CommonMark does not read "**強調。**テキスト" as a strong emphasis, because a punctuation character next to "**"
 * needs a space or a punctuation character on its other side. Text without spaces between words, such as Japanese,
 * breaks this rule often, and kramed reads it as a strong emphasis.
 * Returns true if CommonMark rejects the delimiters for this reason.
 */
function isRejectedByPunctuationRule(before: string, content: string, after: string) {
    const isOutside = (character: string) =>
        character === "" || WHITESPACE.test(character) || PUNCTUATION.test(character);
    const opens = !PUNCTUATION.test(firstCharacter(content)) || isOutside(before);
    const closes = !PUNCTUATION.test(lastCharacter(content)) || isOutside(after);
    return !opens || !closes;
}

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
                name: "linkWithSpaces",
                level: "inline",
                start(src: string) {
                    return src.match(/!?\[/)?.index;
                },
                tokenizer(src: string) {
                    const match = LINK_WITH_SPACES.exec(src);
                    if (!match) {
                        return undefined;
                    }
                    const [raw, image, text, href, title = null] = match;
                    // The text is read as marked reads the text of a link:
                    // a bare URL in it is not a link, and a link in it replaces this link.
                    const state = this.lexer.state as { inLink: boolean; linkEmitted: boolean };
                    const { inLink, linkEmitted } = state;
                    state.inLink = true;
                    state.linkEmitted = false;
                    const tokens = this.lexer.inlineTokens(text);
                    const hasLink = state.linkEmitted;
                    state.inLink = inLink;
                    state.linkEmitted = linkEmitted;
                    if (image) {
                        return { type: "image", raw, href, title, text, tokens };
                    }
                    if (hasLink) {
                        return undefined;
                    }
                    state.linkEmitted = true;
                    return { type: "link", raw, href, title, text, tokens };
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
            // "~text~" stays as text. marked reads "~~text~~".
            del(src: string) {
                if (src.startsWith("~") && !src.startsWith("~~")) {
                    return undefined;
                }
                return false;
            },
            // maskedSrc is the whole inline text, in which marked has hidden code, links and escaped characters,
            // so that "**" inside them does not close the emphasis.
            emStrong(src: string, maskedSrc: string, prevChar = "") {
                if (!src.startsWith("**") || prevChar === "*") {
                    return false;
                }
                const match = STRONG.exec(maskedSrc.slice(maskedSrc.length - src.length));
                if (!match) {
                    return false;
                }
                const raw = src.slice(0, match[0].length);
                const text = raw.slice(2, -2);
                const after = firstCharacter(src.slice(raw.length));
                if (!isRejectedByPunctuationRule(prevChar, text, after)) {
                    // marked reads the strong emphasis.
                    return false;
                }
                return { type: "strong", raw, text, tokens: this.lexer.inlineTokens(text) };
            },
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
            // The address of a link or an image is written as it is in the source, as kramed does.
            // HonKit resolves the address to a page or a file later, and "日本語.md" has to stay "日本語.md" for that.
            // Everything else is written by the default renderer of marked.
            link(token) {
                const html = Renderer.prototype.link.call(this, { ...token, href: ADDRESS_PLACEHOLDER });
                // The address of "<https://example.com/?a&amp;b>" is literal text. In other links,
                // a character reference in the address stays a character reference.
                const isAutolink = (token as { autolink?: boolean }).autolink;
                const href = isAutolink ? escapeHTML(token.href) : escapeAttribute(token.href);
                return html.replace(ADDRESS_PLACEHOLDER, () => href);
            },
            image(token) {
                const html = Renderer.prototype.image.call(this, { ...token, href: ADDRESS_PLACEHOLDER });
                return html.replace(ADDRESS_PLACEHOLDER, () => escapeAttribute(token.href));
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
