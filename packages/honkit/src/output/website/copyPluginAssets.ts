import path from "path";
import ASSET_FOLDER from "../../constants/pluginAssetsFolder";
import fs from "../../utils/fs";
import Output from "../../models/output";
import Plugin from "../../models/plugin";
import { forEachSeries } from "../../utils/async";
/**
 Copy all assets from plugins.
 Assets are files stored in "_assets"
 nd resources declared in the plugin itself.

 @param {Output}
 @return {Promise}
 */

function copyPluginAssets(output) {
    const book = output.getBook();

    // Don't copy plugins assets for language book
    // It'll be resolved to the parent folder
    if (book.isLanguageBook()) {
        return Promise.resolve(output);
    }

    const plugins = output
        .getPlugins()

        // We reverse the order of plugins to copy
        // so that first plugins can replace assets from other plugins.
        .reverse();

    return forEachSeries(plugins, (plugin) => {
        return copyAssets(output, plugin).then(() => {
            return copyResources(output, plugin);
        });
    }).then(() => output);
}

/**
 Copy assets from a plugin

 @param {Plugin}
 @return {Promise}
 */
function copyAssets(output, plugin) {
    const logger = output.getLogger();
    const pluginRoot = plugin.getPath();
    const options = output.getOptions();

    const outputRoot = options.get("root");
    const assetOutputFolder = path.join(outputRoot, "gitbook");
    const prefix = options.get("prefix");

    const assetFolder = path.join(pluginRoot, ASSET_FOLDER, prefix);

    if (!fs.existsSync(assetFolder)) {
        return Promise.resolve();
    }

    logger.debug.ln("copy assets from theme", assetFolder);
    return fs.copyDir(assetFolder, assetOutputFolder, {
        deleteFirst: false,
        overwrite: true,
        confirm: false
    });
}

/**
 Copy resources from a plugin
 @return {Promise}
 */
function copyResources(output: Output, plugin: Plugin) {
    const logger = output.getLogger();

    const options = output.getOptions();
    const outputRoot = options.get("root");

    const state = output.getState();
    const resources = state.getResources();

    const pluginRoot = plugin.getPath();
    const pluginResources = resources.get(plugin.getName());

    let assetsFolder = pluginResources.get("assets");
    const assetOutputFolder = path.join(outputRoot, "gitbook", plugin.getNpmID());

    if (!assetsFolder) {
        return Promise.resolve();
    }

    // Resolve assets folder
    assetsFolder = path.resolve(pluginRoot, assetsFolder);
    if (!fs.existsSync(assetsFolder)) {
        logger.warn.ln(`assets folder for plugin "${plugin.getName()}" doesn't exist`);

        return Promise.resolve();
    }

    logger.debug.ln("copy resources from plugin", assetsFolder);

    return fs.copyDir(assetsFolder, assetOutputFolder, {
        deleteFirst: false,
        overwrite: true,
        confirm: false
    });
}

export default copyPluginAssets;
