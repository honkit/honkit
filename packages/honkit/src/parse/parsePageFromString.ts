import fm from "front-matter";
import direction from "direction";
import { fromJS } from "../utils/immutableCompat";

/**
 * Parse a page, its content and the YAMl header
 *
 * @param {Page} page
 * @param {string} content
 * @return {Page}
 */

function parsePageFromString(page, content) {
    // Parse page YAML
    const parsed = fm(content);
    // Text or a list between two "---" is not a header of names and values.
    // It is content of the page: a horizontal rule, the text and another "---".
    const { attributes, body } = isPlainObject(parsed.attributes) ? parsed : { attributes: {}, body: content };

    return page.merge({
        content: body,
        attributes: fromJS(attributes),
        dir: direction(body)
    });
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
    return Object.prototype.toString.call(value) === "[object Object]";
}

export default parsePageFromString;
