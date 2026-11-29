import honkit from "../honkit";
import encodeSummary from "./encodeSummary";
import encodeGlossary from "./encodeGlossary";
import encodeReadme from "./encodeReadme";
import encodeLanguages from "./encodeLanguages";

/**
 Encode a book to JSON

 @param {Book}
 @return {Object}
 */
function encodeBookToJson(book) {
    const config = book.getConfig();
    const language = book.getLanguage();

    const variables = config.getValue("variables", {});

    return {
        summary: encodeSummary(book.getSummary()),
        glossary: encodeGlossary(book.getGlossary()),
        readme: encodeReadme(book.getReadme()),
        config: book.getConfig().getValues().toJS(),

        languages: book.isMultilingual() ? encodeLanguages(book.getLanguages()) : undefined,

        gitbook: {
            version: honkit.version,
            time: honkit.START_TIME
        },
        honkit: {
            version: honkit.version,
            time: honkit.START_TIME
        },
        book: {
            language: language ? language : undefined,
            // Skip undefined values (e.g. `language: process.env.X` in book.js), as the previous "extend" did
            ...Object.fromEntries(Object.entries(variables.toJS()).filter(([, value]) => value !== undefined))
        }
    };
}

export default encodeBookToJson;
