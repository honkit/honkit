import getSchemaDefaults from "../utils/getSchemaDefaults";
import getSchemaError from "../utils/getSchemaError";
import schema from "../constants/configSchema";
import error from "../utils/error";
import mergeDefaults from "../utils/mergeDefaults";

/**
 Validate a book.json content
 And return a mix with the default value

 @param {Object} bookJson
 @return {Object}
 */

function validateConfig(bookJson) {
    const schemaError = getSchemaError(bookJson, schema, "config");

    // Throw error
    if (schemaError) {
        throw new error.ConfigurationError(new Error(schemaError));
    }

    // Insert default values
    const defaults = getSchemaDefaults(schema);
    return mergeDefaults(bookJson, defaults);
}

export default validateConfig;
