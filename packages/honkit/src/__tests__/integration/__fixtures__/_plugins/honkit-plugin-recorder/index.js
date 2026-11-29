/**
 * A plugin for integration tests.
 *
 * It records the values that HonKit passes to hooks, blocks and filters,
 * and writes them to `plugin-api.json` in the output directory.
 * The snapshot of that file is the contract of the plugin API:
 * it changes when a property is added, removed or changes its type or value.
 */
const records = { hooks: [], blocks: [], filters: [] };
let roots = [];
let version = "";

/**
 * Convert a value into JSON that does not depend on the machine or the time.
 * - function: "[Function]"
 * - Date: "[Date]"
 * - the path of the book or the output directory: "<BOOK>" or "<OUTPUT>"
 * - the version of HonKit: "<VERSION>"
 * - an object deeper than `maxDepth`: "[Object]"
 */
function describe(value, maxDepth = Infinity, seen = []) {
    if (typeof value === "function") {
        return "[Function]";
    }
    // `instanceof Date` is false for a Date of another realm, such as the sandbox of a test runner
    if (Object.prototype.toString.call(value) === "[object Date]") {
        return "[Date]";
    }
    if (Buffer.isBuffer(value)) {
        return `[Buffer: ${value.toString("utf-8")}]`;
    }
    if (typeof value === "string") {
        if (value === version) {
            return "<VERSION>";
        }
        return roots.reduce((text, [root, name]) => {
            if (!text.includes(root)) {
                return text;
            }
            // The rest of the path uses "\" on Windows
            return text.split(root).join(name).replace(/\\/g, "/");
        }, value);
    }
    if (value === undefined) {
        return "[undefined]";
    }
    if (value === null || typeof value !== "object") {
        return value;
    }
    if (seen.includes(value)) {
        return "[Circular]";
    }
    if (seen.length > maxDepth) {
        return Array.isArray(value) ? "[Array]" : "[Object]";
    }
    const nextSeen = [...seen, value];
    if (Array.isArray(value)) {
        return value.map((item) => describe(item, maxDepth, nextSeen));
    }
    const result = {};
    // Include the non-enumerable properties, such as the deprecated getters
    for (const key of Object.getOwnPropertyNames(value).sort()) {
        const descriptor = Object.getOwnPropertyDescriptor(value, key);
        // Do not call a getter here: a deprecated property is a getter that logs a warning.
        // The values of the deprecated properties are recorded by recordDeprecatedApi().
        result[key] = descriptor.get ? "[Getter]" : describe(descriptor.value, maxDepth, nextSeen);
    }
    return result;
}

function setRoots(context) {
    version = context.honkit.version;
    // Replace the longer path first: the output directory can be inside the book
    roots = [
        [context.output.root(), "<OUTPUT>"],
        [context.resolve("."), "<BOOK>"]
    ].sort((a, b) => b[0].length - a[0].length);
}

async function recordContextApi(context) {
    await context.output.writeFile("written-by-plugin.txt", "written");
    await context.output.copyFile(context.resolve("README.md"), "copied-by-plugin.md");
    return describe({
        "isMultilingual()": context.isMultilingual(),
        "isLanguageBook()": context.isLanguageBook(),
        'resolve("README.md")': context.resolve("README.md"),
        'readFile("SUMMARY.md")': await context.readFile("SUMMARY.md"),
        'readFileAsString("SUMMARY.md")': await context.readFileAsString("SUMMARY.md"),
        'getPageByPath("chapter/README.md")': context.getPageByPath("chapter/README.md"),
        'getPageByPath("not-found.md")': context.getPageByPath("not-found.md"),
        'renderBlock("markdown", "**bold**")': await context.renderBlock("markdown", "**bold**"),
        'renderInline("markdown", "**bold**")': await context.renderInline("markdown", "**bold**"),
        'config.get("title")': context.config.get("title"),
        'config.get("pluginsConfig.recorder")': context.config.get("pluginsConfig.recorder"),
        'config.get("not.found", "default")': context.config.get("not.found", "default"),
        "output.name": context.output.name,
        "output.root()": context.output.root(),
        'output.resolve("a/b.html")': context.output.resolve("a/b.html"),
        'output.toURL("chapter/README.md")': context.output.toURL("chapter/README.md"),
        'output.toURL("chapter/section.md")': context.output.toURL("chapter/section.md"),
        'output.hasFile("written-by-plugin.txt")': await context.output.hasFile("written-by-plugin.txt"),
        'output.hasFile("not-found.txt")': await context.output.hasFile("not-found.txt")
    });
}

/**
 * The deprecated properties are still used by plugins that were written for GitBook.
 */
function recordDeprecatedApi(context) {
    return describe({
        "book === this": context.book === context,
        "options === config.values": context.options === context.config.values,
        "config.options === config.values": context.config.options === context.config.values,
        "config.values.generator": context.config.values.generator,
        "config.values.output": context.config.values.output,
        generator: context.generator,
        navigation: context.navigation,
        "isSubBook()": context.isSubBook(),
        'contentLink("chapter/README.md")': context.contentLink("chapter/README.md")
    });
}

function recordHook(name, context, argument) {
    const record = { name, argument: describe(argument) };
    if (name === "page") {
        record.deprecated = describe({ progress: argument.progress, sections: argument.sections });
    }
    records.hooks.push(record);
}

/**
 * `this` of a block and a filter has the same API as `this` of a hook, which the init hook records.
 * Record only its keys, and the context of the template.
 */
function describeTemplateThis(context) {
    return {
        keys: describe(context, 0),
        templateContext: context.ctx ? describe(context.ctx.ctx) : "[undefined]"
    };
}

module.exports = {
    hooks: {
        init: function () {
            // A process can build the book more than once: start each build with empty records
            records.hooks = [];
            records.blocks = [];
            records.filters = [];
            setRoots(this);
            records.hooks.push({ name: "init", this: describe(this) });
        },
        "page:before": function (page) {
            recordHook("page:before", this, page);
            page.content += "\n\nAdded by the page:before hook.\n";
            return page;
        },
        page: function (page) {
            recordHook("page", this, page);
            page.content = page.content.replace("</h1>", "</h1>\n<p>Added by the page hook.</p>");
            return page;
        },
        "finish:before": async function () {
            records.hooks.push({
                name: "finish:before",
                api: await recordContextApi(this),
                deprecatedApi: recordDeprecatedApi(this)
            });
        },
        finish: async function () {
            records.hooks.push({ name: "finish" });
            // The order of pages is not a part of the contract: pages can be generated in parallel
            const order = (record) => `${record.argument?.path ?? ""}`;
            const sortByPath = (list) => [...list].sort((a, b) => (order(a) < order(b) ? -1 : order(a) > order(b) ? 1 : 0));
            const hookNames = ["init", "page:before", "page", "finish:before", "finish"];
            const hooks = hookNames.flatMap((name) => sortByPath(records.hooks.filter((record) => record.name === name)));
            await this.output.writeFile("plugin-api.json", JSON.stringify({ ...records, hooks }, null, 2));
        }
    },
    blocks: {
        record: {
            process: function (block) {
                records.blocks.push({ name: "record", argument: describe(block), this: describeTemplateThis(this) });
                return `<div class="recorded">${block.body.trim()}</div>`;
            }
        }
    },
    filters: {
        shout: function (text, suffix) {
            records.filters.push({ name: "shout", arguments: describe([text, suffix]), this: describeTemplateThis(this) });
            return `${text.toUpperCase()}${suffix}`;
        }
    }
};
