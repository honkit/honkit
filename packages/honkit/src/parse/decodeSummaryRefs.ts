import location from "../utils/location";
import File from "../models/file";
import { forEachSeries } from "../utils/async";

type ArticleInput = {
    ref?: string;
    articles?: ArticleInput[];
};

type PartInput = {
    articles?: ArticleInput[];
};

/**
 * Decode each segment of a pathname: "my%20page.md" -> "my page.md"
 * Returns the pathname as it is when it is malformed,
 * or when a decoded segment would add a path separator (%2F).
 */
function decodePathname(pathname: string): string {
    try {
        const segments = pathname.split("/").map((segment) => decodeURIComponent(segment));
        return segments.some((segment) => /[\\/]/.test(segment)) ? pathname : segments.join("/");
    } catch {
        return pathname;
    }
}

/**
 * The decoded ref is stored in the summary, and the summary reads it again as a link:
 * "#" and "?" would start an anchor or a query, ":" would look like a URL scheme,
 * and "(", ")", "<", ">" would end the link when the summary is written back by `honkit init`.
 * A ref whose decoded pathname has one of them is kept as written.
 */
const UNSAFE_DECODED_CHARACTERS = /[#?:()<>]/;

/**
 * Return the ref with the decoded pathname when the ref points to a page by its encoded name.
 * Pages are keyed by their real file name, so "my%20page.md" is read as "my page.md".
 * The ref is kept as written when the file as written exists,
 * or when the decoded file is not a page (a PDF keeps its escapes, like a link in a page).
 */
function decodeRef(book, ref: string | undefined): Promise<string | undefined> {
    if (!ref || location.isExternal(ref)) {
        return Promise.resolve(ref);
    }

    const hashIndex = ref.indexOf("#");
    const pathname = hashIndex === -1 ? ref : ref.slice(0, hashIndex);
    const hash = hashIndex === -1 ? "" : ref.slice(hashIndex);
    const decoded = decodePathname(pathname);
    if (!pathname || decoded === pathname || UNSAFE_DECODED_CHARACTERS.test(decoded)) {
        return Promise.resolve(ref);
    }

    const fs = book.getContentFS();
    const filePath = location.flatten(decoded);
    return fs.exists(location.flatten(pathname)).then((existsAsWritten) => {
        if (existsAsWritten) {
            return ref;
        }
        // A folder named like a page ("notes.md/") is not a page
        const stat = fs.get("fsStatFile");
        return Promise.resolve()
            .then(() => stat(fs.resolve(filePath)))
            .then(
                (stats) =>
                    !stats.isDirectory() && File.createWithFilepath(filePath).getParser() ? decoded + hash : ref,
                () => ref
            );
    });
}

function decodeArticles(book, articles: ArticleInput[] | undefined): Promise<void> {
    return forEachSeries(articles ?? [], (article: ArticleInput) => {
        return decodeRef(book, article.ref).then((ref) => {
            article.ref = ref;
            return decodeArticles(book, article.articles);
        });
    });
}

/**
 * Resolve the refs of SUMMARY that point to a page by its percent-encoded name,
 * like a link in a page does: [My page](my%20page.md) is the page "my page.md".
 * The parts are changed in place.
 */
function decodeSummaryRefs(book, parts: PartInput[]): Promise<PartInput[]> {
    return forEachSeries(parts, (part: PartInput) => decodeArticles(book, part.articles)).then(() => parts);
}

export default decodeSummaryRefs;
