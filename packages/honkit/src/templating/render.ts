import timing from "../utils/timing";
import TemplateOutput from "../models/templateOutput";
import replaceShortcuts from "./replaceShortcuts";
import { fromCallback } from "../utils/async";
import { toCompiledIncludeSource, toCompiledSource } from "./compileCache";

/**
 * Render a template
 *
 * @param {TemplateEngine} engine
 * @param {string} filePath: absolute path for the loader
 * @param {string} content
 * @param {Object} context (optional)
 * @param {boolean} fromFile (optional) the content is a template file, such as a layout of the theme. Its compiled code is cached.
 * @return {Promise<TemplateOutput>}
 */
function renderTemplate(engine, filePath, content, context, fromFile = false) {
    context = context || {};

    // Mutable objects to contains all blocks requiring post-processing
    const blocks = {};

    // Create nunjucks environment
    const env = engine.toNunjucks(blocks);

    // Replace shortcuts from plugin's blocks
    content = replaceShortcuts(engine.getBlocks(), filePath, content);

    return timing.measure(
        "template.render",

        fromCallback(
            env.renderString.bind(env),
            fromFile ? toCompiledSource(env, content, filePath) : toCompiledIncludeSource(env, content, filePath),
            context,
            {
                path: filePath
            }
        )
            .then((content) => {
                return TemplateOutput.create(content, blocks);
            })
            .catch((error) => {
                console.log("env:", env);
                console.log("context:", context);
                console.log("content:", content);
                addRawBlockHint(error);
                console.error("rendering error:", error);
                return Promise.reject(error);
            })
    );
}

const UNKNOWN_TAG = /unknown block tag: (\S+)/;

/**
 * A tag that the template engine does not know is often text of the page: an example of another template language
 * in code of a list or a quote. Only code at the top level of a page is kept from the template engine,
 * so the error says how to write such a tag.
 */
function addRawBlockHint(error: unknown) {
    if (!(error instanceof Error)) {
        return;
    }
    const unknownTag = UNKNOWN_TAG.exec(error.message);
    if (!unknownTag) {
        return;
    }
    error.message += `\n  If "{% ${unknownTag[1]} %}" is text of the page and not a tag, write it between {% raw %} and {% endraw %}.`;
}

export default renderTemplate;
