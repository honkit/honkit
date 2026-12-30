import reduce from "lodash/reduce";
import * as cheerio from "cheerio";

type CheerioOptions = cheerio.CheerioOptions & {
    // https://github.com/cheeriojs/cheerio/issues/1260
    // useHtmlParser2 is not in the types
    _useHtmlParser2: boolean;
};
/**
 * Load an HTML string and return a cheerio instance
 * @param html
 */
export function loadHtml(html: string): cheerio.CheerioAPI {
    return cheerio.load(html, { _useHtmlParser2: true } as CheerioOptions);
}
/**
 Parse an HTML string and return its content.
 The content of a whole document ("<html><head>...</head><body>...</body></html>") is the content of its body.

 @param html
 @return {cheerio.Root}
 */
export function parse(html: string): cheerio.CheerioAPI {
    const $ = loadHtml(html);
    $("head").remove();
    $("html, body").each((_, el) => {
        $(el).replaceWith($(el).contents());
    });

    return $;
}

/**
 Return main element for a DOM

 @param {cheerio.DOM}
 @return {cheerio.Node}
 */
export function root($) {
    const $el = $("html, body, > div").first();
    return $el.length > 0 ? $el : $.root();
}

/**
 Return text node of an element

 @param {cheerio.Node}
 @return {string}
 */
export function textNode($el) {
    return reduce(
        $el.children,
        (text, e) => {
            if (e.type == "text") text += e.data;
            return text;
        },
        ""
    );
}

/**
 Cleanup a DOM by removing all useless divs

 @param {cheerio.Node}
 @param {cheerio.DOM}
 @return {cheerio.Node}
 */
export function cleanup($el, $) {
    $el.find("div").each(function () {
        const $div = $(this);
        cleanup($div, $);

        $div.replaceWith($div.html());
    });

    return $el;
}
