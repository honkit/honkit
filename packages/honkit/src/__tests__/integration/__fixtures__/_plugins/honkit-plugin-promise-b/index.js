/**
 * A plugin for integration tests, used after honkit-plugin-promise-a.
 *
 * Its hooks do not wait, so they would run before the hooks of honkit-plugin-promise-a
 * if HonKit did not wait for a hook of one plugin before it calls the next one.
 * It records whether it received the page that honkit-plugin-promise-a returned,
 * and writes the records to `plugin-promise.json` in the finish hook.
 * Its hooks return nothing, a page, or a thenable that is not a native promise.
 */
const shared = require("../honkit-plugin-promise-a/shared");

module.exports = {
    hooks: {
        init: function () {
            shared.get().hooks.push("init: b");
        },
        "page:before": function (page) {
            const received = page.content.includes("Added by promise-a in page:before.");
            shared.pageEvent(page.path, `page:before: b (received the page of a: ${received})`);
            // Return nothing: HonKit keeps the page that it passed to this hook
            return undefined;
        },
        page: function (page) {
            const received = page.content.includes("Added by promise-a in page.");
            shared.pageEvent(page.path, `page: b (received the page of a: ${received})`);
            page.content += "\n<p>Added by promise-b in page.</p>";
            // Return a thenable that is not a native promise, like a promise of Q or bluebird
            return {
                then(onFulfilled) {
                    return Promise.resolve(onFulfilled(page));
                }
            };
        },
        "finish:before": function () {
            shared.get().hooks.push("finish:before: b");
        },
        finish: async function () {
            shared.get().hooks.push("finish: b");
            const records = shared.get();
            const pages = {};
            for (const pagePath of Object.keys(records.pages).sort()) {
                pages[pagePath] = records.pages[pagePath];
            }
            await this.output.writeFile("plugin-promise.json", JSON.stringify({ ...records, pages }, null, 2));
        }
    }
};
