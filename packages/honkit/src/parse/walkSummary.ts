import { forEachSeries } from "../utils/async";

/**
 Walk over a list of articles

 @param {List<Article>} articles
 @param {Function(article)}
 @return {Promise}
 */
function walkArticles(articles, fn) {
    return forEachSeries(articles, (article) => {
        return Promise.resolve(fn(article)).then(() => {
            return walkArticles(article.getArticles(), fn);
        });
    });
}

/**
 Walk over summary and execute "fn" on each article

 @param {Summary} summary
 @param {Function(article)}
 @return {Promise}
 */

function walkSummary(summary, fn) {
    const parts = summary.getParts();

    return forEachSeries(parts, (part) => {
        return walkArticles(part.getArticles(), fn);
    });
}

export default walkSummary;
