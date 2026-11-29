import Immutable from "immutable";
import Plugins from "../plugins";
import Promise from "../utils/promise";

/**
 * Load and setup plugins
 *
 * @param {Output}
 * @return {Promise<Output>}
 */

function preparePlugins(output) {
    const book = output.getBook();

    return (
        Promise()
            // Only load plugins for main book
            .then(() => {
                if (book.isLanguageBook()) {
                    return output.getPlugins();
                } else {
                    return Plugins.loadForBook(book);
                }
            })

            // Update book's configuration using the plugins
            .then((plugins) => {
                return Plugins.validateConfig(book, plugins).then((newBook) => {
                    return output.merge({
                        book: newBook,
                        // loadForBook resolves to a plain array. Immutable v3's merge() deeply
                        // converted it to a List, but v4+ no longer coerces merged values,
                        // so convert it explicitly to keep `plugins` a List.
                        plugins: Immutable.List(plugins)
                    });
                });
            })
    );
}

export default preparePlugins;
