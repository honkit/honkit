import { createHeadingSlugger } from "../../utils/headingId";

/**
 Add ID to all headings.
 A heading that has an id keeps it, and no other heading of the page gets the same id.

 @param {HTMLDom} $
 */
function addHeadingId($) {
    const slugger = createHeadingSlugger();
    const $headings = $("h1,h2,h3,h4,h5,h6");
    $headings.each((_, heading) => {
        const id = $(heading).attr("id");
        if (id) {
            slugger.reserve(id);
        }
    });
    $headings.each((_, heading) => {
        const $heading = $(heading);
        if ($heading.attr("id")) {
            return;
        }
        const id = slugger.slug($heading.text());
        // The text of a heading can have no letter or number, such as an emoji: an empty id is not valid.
        if (id !== "") {
            $heading.attr("id", id);
        }
    });
    return Promise.resolve();
}

export default addHeadingId;
