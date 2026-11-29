import validateConfig from "./validateConfig";
import CONFIG_FILES from "../constants/configFiles";
import { findMapSeries } from "../utils/async";
import { useMarkdownParser } from "./useMarkdownParser";

/**
 Parse configuration from "book.json" or "book.js"

 @param {Book} book
 @return {Promise<Book>}
 */

function parseConfig(book) {
    const fs = book.getFS();
    let config = book.getConfig();

    return findMapSeries(CONFIG_FILES, (filename) => {
        // Is this file ignored?
        if (book.isFileIgnored(filename)) {
            return;
        }

        // Try loading it
        return fs
            .loadAsObject(filename)
            .then((cfg) => {
                return fs.statFile(filename).then((file) => {
                    return {
                        file: file,
                        values: cfg
                    };
                });
            })
            .catch((err) => {
                if (err.code != "MODULE_NOT_FOUND") throw err;
                else return Promise.resolve(false);
            });
    }).then((found) => {
        let values = found ? found.values : {};
        values = validateConfig(values);

        // Set the file
        if (found && found.file) {
            config = config.setFile(found.file);
        }

        // Merge with old values
        config = config.mergeValues(values);

        const result = book.setConfig(config);
        // The book of a language uses the parser of its parent
        if (!book.isLanguageBook()) {
            useMarkdownParser(result);
        }
        return result;
    });
}

export default parseConfig;
