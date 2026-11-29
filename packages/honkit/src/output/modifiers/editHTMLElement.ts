import { forEachSeries } from "../../utils/async";

/**
 Edit all elements matching a selector
 */

function editHTMLElement($, selector, fn) {
    const $elements = $(selector);

    return forEachSeries($elements, (el) => {
        const $el = $(el);
        return fn($el);
    });
}

export default editHTMLElement;
