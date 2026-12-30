import * as dom from "./dom";

const SELECTOR_LIST = "ol, ul";
// Only the link of the entry itself, not the links of nested entries (loose lists wrap them in <p>)
const SELECTOR_LINK = "> a, > p > a";
const SELECTOR_PART = "h2, h3, h4";

/**
 Find a list

 @param {cheerio.Node}
 @return {cheerio.Node}
 */
function findList($parent) {
    const $container = $parent.children(".olist");
    if ($container.length > 0) $parent = $container.first();

    return $parent.children(SELECTOR_LIST);
}

/**
 Parse a ul list and return list of chapters recursvely

 @param {cheerio.Node}
 @param {cheerio.DOM}
 @return {Array}
 */
function parseList($ul, $) {
    const articles = [];

    $ul.children("li").each(function () {
        const article: any = {};
        const $li = $(this);

        // Get text for the entry
        const $p = $li.children("p");
        article.title = ($p.text() || dom.textNode($li.get(0))).trim();

        // Parse link
        const $links = $li.find(SELECTOR_LINK);
        // "<a name="x"></a>" can be next to the link or the text of the entry
        const $a = $links.filter("[href]").length > 0 ? $links.filter("[href]") : $links;
        if ($a.length > 0) {
            // An anchor can have no text, such as a link of an icon: the entry has the next text then
            article.title = $a.first().text() || $links.text().trim() || article.title;
            // "<a name="x">" has no href: it is an entry without a link
            const href = $a.attr("href");
            if (href !== undefined) {
                // "/page.md" is a path from the root of the book, but "//example.com" is another host
                article.ref = href.replace(/\\/g, "/").replace(/^\/(?!\/)/, "");
            }
        }

        // Sub articles
        const $sub = findList($li);
        article.articles = parseList($sub, $);

        if (!article.title) return;
        articles.push(article);
    });

    return articles;
}

/**
 Find all parts and their corresponding lists

 @param {cheerio.Node}
 @param {cheerio.DOM}
 @return {Array<{title: String, list: cheerio.Node}>}
 */
function findParts($parent, $) {
    // Find parts and lists
    // TODO asciidoc compatibility
    const partsAndLists = $parent.children(`${SELECTOR_LIST}, ${SELECTOR_PART}`);

    // Group each part with the list after
    const parts = [];
    let previousPart = null;

    partsAndLists.each((i, el) => {
        if (isPartNode(el)) {
            if (previousPart !== null) {
                // The previous part was empty
                parts.push(previousPart);
            }
            previousPart = {
                title: getPartTitle(el, $),
                list: null
            };
        } else {
            // It is a list
            if (previousPart !== null) {
                previousPart.list = el;
            } else {
                previousPart = {
                    title: "",
                    list: el
                };
            }
            parts.push(previousPart);
            previousPart = null;
        }
    });

    // Last part might be empty
    if (previousPart !== null) {
        parts.push(previousPart);
    }

    return parts;
}

/**
 True if the element is a part

 @param el
 @return {boolean}
 */
function isPartNode(el) {
    return SELECTOR_PART.indexOf(el.name) !== -1;
}

/**
 Parse the title of a part element

 @param el
 @param {cheerio.DOM} $
 @return {string}
 */
function getPartTitle(el, $) {
    return $(el).text().trim();
}

export type SummaryPart = {
    title: string;
    articles: any[]; // TODO: correct type
};

/**
 Parse an HTML content into a tree of articles/parts

 @param {string} html
 @return {Object}
 */
function parseSummary(html: string): { parts: SummaryPart[] } {
    const $ = dom.parse(html);
    const $root = dom.cleanup(dom.root($), $);

    const parts = findParts($root, $);

    // Parse each list
    const parsedParts = [];
    for (const part of parts) {
        parsedParts.push({
            title: part.title,
            articles: parseList($(part.list), $)
        });
    }

    return {
        parts: parsedParts
    };
}

export default parseSummary;
