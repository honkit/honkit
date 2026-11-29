import path from "path";
import Promise from "../utils/promise";
import generatePage from "./generatePage";
import { getCache } from "./page-cache";
import { isProfileEnabled } from "../utils/profile";

/**
 Output all pages using a generator

 @param {Generator} generator
 @param {Output} output
 @return {Promise<Output>}
 */
function generatePages(generator, output) {
    const cache = getCache();
    const pages = output.getPages();
    const logger = output.getLogger();

    // Is generator ignoring assets?
    if (!generator.onPage) {
        return Promise(output);
    }

    const root = output.book.getContentRoot();
    const isIncrementBuilding = output.incrementalChangeFileSet.size !== 0;
    const generate = (page) => {
        const file = page.getFile();

        const absoluteFilePath = path.join(root, file.getPath());
        // When incremental build
        if (isIncrementBuilding && !output.incrementalChangeFileSet.has(absoluteFilePath)) {
            logger.debug.ln(`skip generate page "${file.getPath()}"`);
            return; // Skip build
        }
        return generatePage(output, page)
            .then((resultPage) => {
                // It call renderToString
                // Create page file
                return generator.onPage(output, resultPage);
            })
            .catch((err) => {
                logger.error.ln(`error while generating page "${file.getPath()}":`);
                throw err;
            });
    };
    // With --profile, generate pages one by one.
    // Pages are normally generated concurrently, so the time of each step would include
    // time spent on other pages and would not tell which page or step is slow.
    const generated = isProfileEnabled()
        ? pages
              .valueSeq()
              .toArray()
              .reduce((prev, page) => prev.then(() => generate(page)), Promise(undefined))
        : Promise.all(pages.valueSeq().map(generate).toArray());
    return generated.then(() => {
        // update caches
        cache.save();
        return output;
    });
}

export default generatePages;
