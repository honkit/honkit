import * as cheerio from "cheerio";
import { forEachSeries } from "../../utils/async";

// How the page is written after the operations.
const serializeOptions = {
    // The page was read with htmlparser2, so it is written with its serializer (dom-serializer).
    // Without this option, $.html() writes the page with the serializer of parse5, which does not know
    // the elements of htmlparser2 as HTML elements: it wrote "<br></br>" and escaped the text of <script> and <style>.
    // https://github.com/honkit/honkit/issues/417
    _useHtmlParser2: true,
    // Characters outside of ASCII are written as they are, not as "&#x3042;".
    encodeEntities: "utf8",
    // An attribute without a value is written as alt="", as before.
    emptyAttrs: true
};

const TEXT_ESCAPES: Record<string, string> = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    "\u00a0": "&nbsp;"
};

// The serializer writes the text of these elements as it is, but the parser reads character references in it.
// <script> and <style> are not here: the parser reads their text as it is too.
const ELEMENTS_WITH_UNESCAPED_TEXT = "noscript,iframe,noembed,noframes,xmp,plaintext";

/**
 * The serializer writes the text of <noscript> or <iframe> as it is, as it does for <script>.
 * But the parser reads a character reference in it, so "&lt;b&gt;" is the text "<b>":
 * written as it is, it would become an element, and "&lt;/iframe&gt;" would close the iframe.
 * The text is escaped here, before the page is written.
 */
function escapeUnescapedText($: cheerio.CheerioAPI) {
    $(ELEMENTS_WITH_UNESCAPED_TEXT)
        .contents()
        .each((_, node) => {
            if (node.type === "text") {
                node.data = node.data.replace(/[&<>\u00a0]/g, (character) => TEXT_ESCAPES[character]);
            }
        });
}

/**
 Apply a list of operations to a page and
 output the new page.

 @param {Page}
 @param {List|Array<Transformation>}
 @return {Promise<Page>}
 */
function modifyHTML(page, operations) {
    const html = page.getContent();
    // @ts-expect-error
    const $ = cheerio.load(html, { _useHtmlParser2: true });

    return forEachSeries(operations, (op) => {
        return op($);
    }).then(() => {
        escapeUnescapedText($);
        return page.set("content", $.html(serializeOptions as cheerio.CheerioOptions));
    });
}

export default modifyHTML;
