import GithubSlugger, { slug as slugText } from "github-slugger";
import legacySlug from "github-slugid";
import { loadHtml } from "@honkit/html";

/**
 * The id for the text of a heading, without a look at the other headings of the page
 */
export function slugHeadingText(text: string): string {
    return slugText(text);
}

export type HeadingSlugger = {
    /**
     * The id for the text of a heading. A text that was given before gets "-1", "-2" at the end.
     * It is empty when the text has no letter or number, such as an emoji: that heading gets no id.
     */
    slug(text: string): string;
    /** An id that a heading of the page already has: no other heading gets it. */
    reserve(id: string): void;
};

/**
 * Make the ids of the headings of one page, as GitHub does for a Markdown file:
 * lower case, spaces become "-", and characters other than letters, numbers, "-" and "_" are removed.
 * The second heading with the same text gets "-1" at the end, so that each heading of a page has its own id.
 */
export function createHeadingSlugger(): HeadingSlugger {
    const slugger = new GithubSlugger();
    return {
        slug(text) {
            if (slugText(text) === "") {
                return "";
            }
            return slugger.slug(text);
        },
        reserve(id) {
            slugger.occurrences[id] ??= 0;
        }
    };
}

/**
 * The ids of the headings of a page that HonKit 8.0.0 and before made in another way, from the old id to the new id.
 * Before, "_" and other symbols were removed, other characters such as an emoji were kept,
 * and two headings with the same text had the same id.
 *
 * An old id is left out when a link with it can not be changed safely:
 * - a heading that has an id in the source keeps it
 * - an old id that several headings had: a link went to the first one, so only the first one is listed
 * - an old id that is also a new id of the page: a link with it can be a link that is already changed
 * - a heading without a new id, because its text has no letter or number
 *
 * `honkit migrate` uses this to change the links of a book. It is removed with the command.
 */
export function listChangedHeadingIds(html: string): Map<string, string> {
    const $ = loadHtml(html);
    const slugger = createHeadingSlugger();
    const $headings = $("h1,h2,h3,h4,h5,h6");
    $headings.each((_, heading) => {
        const id = $(heading).attr("id");
        if (id) {
            slugger.reserve(id);
        }
    });
    const newIds = new Set<string>();
    const firstNewIds = new Map<string, string>();
    $headings.each((_, heading) => {
        const $heading = $(heading);
        const id = $heading.attr("id");
        if (id) {
            newIds.add(id);
            return;
        }
        const text = $heading.text();
        const oldId = legacySlug(text);
        const newId = slugger.slug(text);
        newIds.add(newId);
        if (!firstNewIds.has(oldId)) {
            firstNewIds.set(oldId, newId);
        }
    });
    const changedIds = new Map<string, string>();
    for (const [oldId, newId] of firstNewIds) {
        if (oldId !== "" && newId !== "" && oldId !== newId && !newIds.has(oldId)) {
            changedIds.set(oldId, newId);
        }
    }
    return changedIds;
}
