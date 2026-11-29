import Immutable from "immutable";
import getSchemaDefaults from "../utils/getSchemaDefaults";
import getSchemaError from "../utils/getSchemaError";
import error from "../utils/error";
import mergeDefaults from "../utils/mergeDefaults";
import { reduceSeries } from "../utils/async";

/**
 Validate one plugin for a book and update book's confiration

 @param {Book}
 @param {Plugin}
 @return {Book}
 */
function validatePluginConfig(book, plugin) {
    let config = book.getConfig();
    const packageInfos = plugin.getPackage();

    const configKey = ["pluginsConfig", plugin.getName()].join(".");

    let pluginConfig = config.getValue(configKey, {}).toJS();

    const schema = (packageInfos.get("gitbook") || Immutable.Map()).toJS();
    if (!schema) return book;

    // Normalize schema
    schema.id = `/${configKey}`;
    schema.type = "object";

    // Validate and throw if invalid
    const schemaError = getSchemaError(pluginConfig, schema, configKey);

    // Throw error
    if (schemaError) {
        throw new error.ConfigurationError(new Error(schemaError));
    }

    // Insert default values
    const defaults = getSchemaDefaults(schema);
    pluginConfig = mergeDefaults(pluginConfig, defaults);

    // Update configuration
    config = config.setValue(configKey, pluginConfig);

    // Return new book
    return book.set("config", config);
}

/**
 Validate a book configuration for plugins and
 returns an update configuration with default values.

 @param {Book}
 @param {OrderedMap<String:Plugin>}
 @return {Promise<Book>}
 */

function validateConfig(book, plugins) {
    return reduceSeries(
        plugins,
        (newBook, plugin) => {
            return validatePluginConfig(newBook, plugin);
        },
        book
    );
}

export default validateConfig;
