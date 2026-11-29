/**
 * A plugin for integration tests, used with honkit-plugin-promise-b.
 *
 * Its hooks wait before they return, and the hooks of honkit-plugin-promise-b do not wait.
 * So the records show that HonKit waits for a hook of one plugin before it calls the hook of the next plugin.
 * It also records the Q-style methods of the promises that HonKit returns to a plugin:
 * plugins that were written for GitBook call them.
 */
const shared = require("./shared");

const Q_METHODS = ["then", "catch", "thenResolve", "spread", "fail", "fin", "tap", "progress", "nodeify"];

function describeMethods(promise) {
    const result = {};
    for (const name of Q_METHODS) {
        result[name] = typeof promise[name];
    }
    return result;
}

function describePromise(promise) {
    return {
        returned: describeMethods(promise),
        // A promise that is chained from it
        "then()": describeMethods(promise.then((value) => value)),
        "catch()": describeMethods(promise.catch((error) => error))
    };
}

// `this.ctx.ctx` is the context of the template, which has the page file
const getPagePath = (context) =>
    context.ctx && context.ctx.ctx && context.ctx.ctx.file ? context.ctx.ctx.file.path : "[not in a page: a filter or template.applyBlock()]";

const toText = (value) => (Buffer.isBuffer(value) ? value.toString("utf-8") : value);
const errorCode = (error) => (error && error.code) || "[no code]";

function nodeify(promise) {
    return new Promise((resolve) => {
        const returned = promise.nodeify((error, value) => {
            resolve({ error: error ? errorCode(error) : null, value: toText(value) ?? null, returned: typeof returned });
        });
    });
}

async function recordPromiseApi(context) {
    const surface = {
        readFile: describePromise(context.readFile("README.md")),
        readFileAsString: describePromise(context.readFileAsString("README.md")),
        renderBlock: describePromise(context.renderBlock("markdown", "**bold**")),
        renderInline: describePromise(context.renderInline("markdown", "**bold**")),
        "template.applyBlock": describePromise(context.template.applyBlock("promise", { body: "applied" })),
        "output.hasFile": describePromise(context.output.hasFile("index.html")),
        "output.writeFile": describePromise(context.output.writeFile("promise-written.txt", "written")),
        "output.copyFile": describePromise(context.output.copyFile(context.resolve("README.md"), "promise-copied.md"))
    };

    let finOnSuccess = false;
    let finOnFailure = false;
    const behavior = {
        "readFile(missing).fail()": await context.readFile("missing.md").fail((error) => `failed: ${errorCode(error)}`),
        "readFileAsString().fin() keeps the value": await context
            .readFileAsString("README.md")
            .fin(() => {
                finOnSuccess = true;
            })
            .then((text) => text.split("\n")[0]),
        "readFile(missing).fin() keeps the error": await context
            .readFile("missing.md")
            .fin(() => {
                finOnFailure = true;
            })
            .then(
                () => "resolved",
                (error) => `rejected: ${errorCode(error)}`
            ),
        "fin() is called": { onSuccess: finOnSuccess, onFailure: finOnFailure },
        "renderInline().tap() keeps the value": await context.renderInline("markdown", "**tap**").tap(() => "ignored"),
        "output.hasFile().thenResolve()": await context.output.hasFile("index.html").thenResolve("resolved value"),
        "renderBlock().then().spread()": await context
            .renderBlock("markdown", "*spread*")
            .then((html) => [html.trim(), "second"])
            .spread((first, second) => `${first} + ${second}`),
        "renderInline().progress() returns a promise": typeof context.renderInline("markdown", "x").progress(() => {}).then,
        "renderInline().nodeify(callback)": await nodeify(context.renderInline("markdown", "**nodeify**")),
        "readFile(missing).nodeify(callback)": await nodeify(context.readFile("missing.md"))
    };
    return { surface, behavior };
}

module.exports = {
    hooks: {
        init: async function () {
            shared.reset();
            await shared.delay(20);
            shared.get().hooks.push("init: a");
        },
        "page:before": async function (page) {
            await shared.delay(20);
            shared.pageEvent(page.path, "page:before: a");
            page.content += "\n\nAdded by promise-a in page:before.\n";
            return page;
        },
        page: async function (page) {
            await shared.delay(20);
            shared.pageEvent(page.path, "page: a");
            page.content += "\n<p>Added by promise-a in page.</p>";
            return page;
        },
        "finish:before": async function () {
            await shared.delay(20);
            shared.get().hooks.push("finish:before: a");
            shared.get().promiseApi = await recordPromiseApi(this);
        },
        finish: async function () {
            await shared.delay(20);
            shared.get().hooks.push("finish: a");
        }
    },
    blocks: {
        // `{% promise %}` returns a native promise, `{% promise kind="thenable" %}` a Q-like thenable,
        // and `{% promise kind="string" %}` a string. Each has a post() that waits.
        promise: {
            process: function (block) {
                const kind = (block.kwargs && block.kwargs.kind) || "native";
                const pagePath = getPagePath(this);
                shared.pageEvent(pagePath, `block process: ${kind}`);
                const result = {
                    body: `<span class="promise-${kind}">${block.body.trim()}</span>`,
                    post: async () => {
                        shared.pageEvent(pagePath, `block post start: ${kind}`);
                        await shared.delay(kind === "native" ? 20 : 0);
                        shared.pageEvent(pagePath, `block post end: ${kind}`);
                    }
                };
                if (kind === "string") {
                    // A string result has no post()
                    return result.body;
                }
                if (kind === "thenable") {
                    // An object with only then(), like a promise of another library
                    return {
                        then(onFulfilled) {
                            return Promise.resolve(onFulfilled(result));
                        }
                    };
                }
                return shared.delay(10).then(() => result);
            }
        }
    },
    filters: {
        promiseFilter: function (text) {
            const pagePath = getPagePath(this);
            shared.pageEvent(pagePath, "filter");
            return `[${text}]`;
        }
    }
};
