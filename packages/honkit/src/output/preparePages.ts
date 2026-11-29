import Parse from "../parse";

/**
 List and prepare all pages

 @param {Output}
 @return {Promise<Output>}
 */

function preparePages(output) {
    const book = output.getBook();
    const logger = book.getLogger();

    if (book.isMultilingual()) {
        return Promise.resolve(output);
    }

    return Parse.parsePagesList(book).then((pages) => {
        logger.info.ln("found", pages.size, "pages");

        return output.set("pages", pages);
    });
}

export default preparePages;
