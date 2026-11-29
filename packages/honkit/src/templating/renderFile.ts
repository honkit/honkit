import error from "../utils/error";
import render from "./render";
import { fromCallback } from "../utils/async";

/**
 * Render a template
 *
 * @param {TemplateEngine} engine
 * @param {string} filePath
 * @param {Object} context
 * @return {Promise<TemplateOutput>}
 */
function renderTemplateFile(engine, filePath, context) {
    const loader = engine.getLoader();

    // Resolve the filePath
    const resolvedFilePath = loader.resolve(null, filePath);

    return Promise.resolve()
        .then(() => {
            if (!loader.async) {
                return loader.getSource(resolvedFilePath);
            }

            return fromCallback(loader.getSource.bind(loader), resolvedFilePath);
        })
        .then((result) => {
            if (!result) {
                throw error.TemplateError(new Error("Not found"), {
                    filename: filePath
                });
            }

            return render(engine, result.path, result.src, context, true);
        });
}

export default renderTemplateFile;
