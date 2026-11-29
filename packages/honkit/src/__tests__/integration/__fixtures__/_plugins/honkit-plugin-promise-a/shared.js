/**
 * The state that honkit-plugin-promise-a and honkit-plugin-promise-b share in one build.
 */
const KEY = "__honkitPluginPromiseRecords";

function reset() {
    globalThis[KEY] = { hooks: [], pages: {}, promiseApi: null };
}

function get() {
    if (!globalThis[KEY]) {
        reset();
    }
    return globalThis[KEY];
}

/**
 * Record an event of a page. The pages can be generated in parallel,
 * so the events are recorded per page, and the order is checked within a page.
 */
function pageEvent(pagePath, event) {
    const pages = get().pages;
    (pages[pagePath] = pages[pagePath] || []).push(event);
}

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

module.exports = { reset, get, pageEvent, delay };
