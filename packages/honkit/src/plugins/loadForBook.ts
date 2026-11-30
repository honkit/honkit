import listDepsForBook from "./listDepsForBook";
import { loadPlugin } from "./loadPlugin";

import { PluginResolver } from "./PluginResolver";

/**
 * Load all plugins in a book
 *
 * @param {Book}
 * @return {Promise<Map<String:Plugin>}
 */
function loadForBook(book) {
    const logger = book.getLogger();

    // List the dependencies are defined in book.js
    /**
     * @type {List<PluginDependency>}
     */
    const requirements = listDepsForBook(book);

    // The plugins belong to the book, so look for them from the book first: HonKit can be installed
    // in another place (`npm install -g`, the Docker image, `npx`). Then from HonKit, for the default plugins.
    const pluginResolver = new PluginResolver({ paths: [book.getRoot(), __dirname] });
    const resolvedPaths = new Set<string>();
    const installedPlugins = requirements
        .map((dep) => {
            const name = dep.getName();
            return dep.merge({
                path: pluginResolver.resolvePluginPackageName(name)
            });
        })
        // Two names can resolve to the same package: "gitbook-plugin-search" in book.json and the default "search".
        // Loading it twice runs its hooks twice and makes a layout extend itself, so keep the first one.
        .filter((dep) => {
            const pluginPath = dep.getPath();
            if (resolvedPaths.has(pluginPath)) {
                logger.debug.ln(`plugin "${dep.getName()}" is skipped: ${pluginPath} is already loaded`);
                return false;
            }
            resolvedPaths.add(pluginPath);
            return true;
        });

    // Log state
    logger.info.ln(`${installedPlugins.size} plugins are installed`);
    if (requirements.size !== installedPlugins.length) {
        logger.info.ln(`${requirements.size} explicitly listed`);
    }

    return Promise.all(
        installedPlugins.map((plugin) => {
            return loadPlugin(book, plugin);
        })
    );
}

export default loadForBook;
