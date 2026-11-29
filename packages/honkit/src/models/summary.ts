import is from "is";
import Immutable from "immutable";
import error from "../utils/error";
import LocationUtils from "../utils/location";
import File from "./file";
import SummaryPart from "./summaryPart";
import SummaryArticle from "./summaryArticle";
import parsers from "../parsers";

type Parts = Immutable.List<any>;

type SummaryIndex = {
    // All articles in document order (depth-first, same order as getArticle)
    articles: SummaryArticle[];
    // Normalized path -> first article with that path
    byPath: Map<string, SummaryArticle>;
    // Level -> position of the first article with that level in `articles`
    positionByLevel: Map<string, number>;
};

/**
 * Lookup tables built once per Summary instance.
 * A Summary is immutable, so the tables stay valid for the lifetime of the instance.
 * Without them, getByPath/getNextArticle/getPrevArticle walk the whole summary on every call,
 * and the theme calls them for every article on every page (O(pages × articles²)).
 * https://github.com/honkit/honkit/issues/245
 */
const summaryIndexCache = new WeakMap<object, SummaryIndex>();

class Summary extends Immutable.Record(
    {
        file: new File(),
        parts: Immutable.List()
    },
    "Summary"
) {
    getFile(): File {
        return this.get("file");
    }

    getParts(): Parts {
        return this.get("parts");
    }

    /**
     Return a part by its index
     */
    getPart(i: number) {
        const parts = this.getParts();
        return parts.get(i);
    }

    /**
     Return an article using an iterator to find it.
     if "partIter" is set, it can also return a Part.

     @param {Function} iter
     @param {Function} [partIter]
     @return {Article|Part}
     */
    getArticle(iter, partIter?): SummaryArticle | null {
        const parts = this.getParts();

        return parts.reduce((result, part) => {
            if (result) return result;

            if (partIter && partIter(part)) return part;
            return SummaryArticle.findArticle(part, iter);
        }, null);
    }

    /**
     Return a part/article by its level

     @param {string} level
     @return {Article|Part}
     */
    getByLevel(level: string) {
        function iterByLevel(article) {
            return article.getLevel() === level;
        }

        return this.getArticle(iterByLevel, iterByLevel);
    }

    /**
     Return an article by its path

     @param {string} filePath
     @return {Article}
     */
    getByPath(filePath: string): SummaryArticle {
        return getSummaryIndex(this).byPath.get(LocationUtils.normalize(filePath)) ?? null;
    }

    /**
     Return the first article

     @return {Article}
     */
    getFirstArticle() {
        return this.getArticle((article) => {
            return true;
        });
    }

    /**
     Return next article of an article

     */
    getNextArticle(current: SummaryArticle | string): SummaryArticle {
        const level = typeof current === "string" ? current : current.getLevel();
        const { articles, positionByLevel } = getSummaryIndex(this);
        const position = positionByLevel.get(level);
        if (position === undefined) {
            return null;
        }
        for (let i = position + 1; i < articles.length; i++) {
            if (!articles[i].hasAnchor()) {
                return articles[i];
            }
        }
        return null;
    }

    /**
     Return previous article of an article

     @param {Article} current
     @return {Article}
     */
    getPrevArticle(current) {
        const level = is.string(current) ? current : current.getLevel();
        const { articles, positionByLevel } = getSummaryIndex(this);
        // When the level is not in the summary, the last article without an anchor is returned,
        // as the previous implementation did.
        const position = positionByLevel.get(String(level)) ?? articles.length;
        for (let i = position - 1; i >= 0; i--) {
            if (!articles[i].hasAnchor()) {
                return articles[i];
            }
        }
        return undefined;
    }

    /**
     Return the parent article, or parent part of an article

     @param {String|Article} current
     @return {Article|Part|Null}
     */
    getParent(level) {
        // Coerce to level
        level = is.string(level) ? level : level.getLevel();

        // Get parent level
        const parentLevel = getParentLevel(level);
        if (!parentLevel) {
            return null;
        }

        // Get parent of the position
        const parentArticle = this.getByLevel(parentLevel);
        return parentArticle || null;
    }

    /**
     Render summary as text

     @param {string} parseExt Extension of the parser to use
     @return {Promise<String>}
     */
    toText(parseExt) {
        const file = this.getFile();
        const parts = this.getParts();

        const parser = parseExt ? parsers.getByExt(parseExt) : file.getParser();

        if (!parser) {
            throw error.FileNotParsableError({
                filename: file.getPath()
            });
        }

        return parser.renderSummary({
            parts: parts.toJS()
        });
    }

    /**
     Return all articles as a list

     @return {List<Article>}
     */
    getArticlesAsList() {
        const accu = [];

        this.getArticle((article) => {
            accu.push(article);
        });

        return Immutable.List(accu);
    }

    /**
     Create a new summary for a list of parts

     @param {Lust|Array} parts
     @return {Summary}
     */
    static createFromParts(file, parts) {
        parts = parts.map((part, i) => {
            if (part instanceof SummaryPart) {
                return part;
            }
            return SummaryPart.create(part, i + 1);
        });

        return new Summary({
            file: file,

            // @ts-expect-error ts-migrate(2350) FIXME: Only a void function can be called with the 'new' ... Remove this comment to see the full error message
            parts: new Immutable.List(parts)
        });
    }
}

/**
 Returns parent level of a level

 @param {string} level
 @return {string}
 */
function getParentLevel(level: string) {
    const parts = level.split(".");
    return parts.slice(0, -1).join(".");
}

/**
 Return the lookup tables of a summary, building them on first use.
 This is a module function rather than a method, so that it does not become part of the Summary API.
 */
function getSummaryIndex(summary: Summary): SummaryIndex {
    const cached = summaryIndexCache.get(summary);
    if (cached) return cached;

    const articles: SummaryArticle[] = [];
    const byPath = new Map<string, SummaryArticle>();
    const positionByLevel = new Map<string, number>();
    summary.getArticle((article: SummaryArticle) => {
        const level = article.getLevel();
        if (!positionByLevel.has(level)) {
            positionByLevel.set(level, articles.length);
        }
        const articlePath = article.getPath();
        if (articlePath) {
            const key = LocationUtils.normalize(articlePath);
            if (!byPath.has(key)) {
                byPath.set(key, article);
            }
        }
        articles.push(article);
        return false;
    });

    const index = { articles, byPath, positionByLevel };
    summaryIndexCache.set(summary, index);
    return index;
}

export default Summary;
