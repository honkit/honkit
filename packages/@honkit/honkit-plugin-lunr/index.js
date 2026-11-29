var lunr = require("lunr");
var Entities = require("html-entities").AllHtmlEntities;

var Html = new Entities();

// HonKit generates the books of a multilingual book in the same process, concurrently,
// and reuses this module for all of them. Keep the index, its document store and its
// size budget per output root (one per language), so that one language's search_index.json
// does not contain the pages of the others. Page URLs are relative to the language root,
// so they collide between languages.
var states = {};

// Read an option from "pluginsConfig.lunr" or, for backward compatibility, from "lunr"
function getOption(context, name) {
    return context.config.get("pluginsConfig.lunr." + name) || context.config.get("lunr." + name);
}

function isWebsite(context) {
    return context.output.name === "website";
}

function createSearchIndex(ignoreSpecialCharacters) {
    return lunr(function () {
        this.ref("url");

        this.field("title", { boost: 10 });
        this.field("keywords", { boost: 15 });
        this.field("body");

        if (!ignoreSpecialCharacters) {
            // Don't trim non words characters (to allow search such as "C++")
            this.pipeline.remove(lunr.trimmer);
        }
    });
}

// Same as `index.add(doc)` of lunr 0.5.12, and gives the same index, without its quadratic steps:
// lunr counts each token of a field by filtering the whole field, and inserts tokens one by one
// into sorted arrays (the tokens of the document and the tokens of the whole corpus).
// The result of the pipeline (trimmer, stop words and stemmer) is cached per word, as those functions
// depend only on the word. The test checks that the index is the same as the one of `index.add(doc)`.
function addDocument(state, doc) {
    var index = state.searchIndex;
    var docTokens = {};
    var tokenCounts = {};
    var allTokens = [];

    index._fields.forEach(function (field) {
        var fieldTokens = runPipeline(state, lunr.tokenizer(doc[field.name]));
        var counts = new Map();
        fieldTokens.forEach(function (token) {
            counts.set(token, (counts.get(token) || 0) + 1);
        });
        docTokens[field.name] = fieldTokens;
        tokenCounts[field.name] = counts;
        allTokens = allTokens.concat(fieldTokens);
    });

    var allDocumentTokens = lunr.SortedSet.load(sortedUnique(allTokens));
    var docRef = doc[index._ref];

    index.documentStore.set(docRef, allDocumentTokens);
    // index.corpusTokens is sorted once, before the index is written (see getIndex)
    allDocumentTokens.elements.forEach(function (token) {
        state.corpusTokens.add(token);
    });

    for (var i = 0; i < allDocumentTokens.length; i++) {
        var token = allDocumentTokens.elements[i];
        var tf = index._fields.reduce(function (memo, field) {
            var fieldLength = docTokens[field.name].length;

            if (!fieldLength) return memo;

            var tokenCount = tokenCounts[field.name].get(token) || 0;

            return memo + (tokenCount / fieldLength) * field.boost;
        }, 0);

        index.tokenStore.add(token, { ref: docRef, tf: tf });
    }

    index.eventEmitter.emit("add", doc, index);
}

function runPipeline(state, tokens) {
    var stack = state.searchIndex.pipeline._stack;
    var cache = state.pipelineCache;
    var out = [];
    for (var i = 0; i < tokens.length; i++) {
        var token = tokens[i];
        var result;
        if (cache.has(token)) {
            result = cache.get(token);
        } else {
            result = token;
            for (var j = 0; j < stack.length; j++) {
                result = stack[j](result, i, tokens);
                if (result === void 0) break;
            }
            cache.set(token, result);
        }
        if (result !== void 0) out.push(result);
    }
    return out;
}

// lunr.SortedSet compares elements with < and >, as the default sort of arrays does for strings
function sortedUnique(tokens) {
    return Array.from(new Set(tokens)).sort();
}

// Return the index with its corpus tokens
function getIndex(state) {
    var index = state.searchIndex;
    index.corpusTokens = lunr.SortedSet.load(sortedUnique(Array.from(state.corpusTokens)));
    return index;
}

function createState(context) {
    return {
        searchIndex: createSearchIndex(getOption(context, "ignoreSpecialCharacters")),
        // Result of the pipeline for each word
        pipelineCache: new Map(),
        // Tokens of all the documents
        corpusTokens: new Set(),
        // Map of Lunr ref to document
        documentsStore: {},
        searchIndexEnabled: true,
        indexSize: 0
    };
}

// Called with the `this` context provided by HonKit
function getState(context) {
    var root = context.output.root();
    if (!states[root]) {
        states[root] = createState(context);
    }
    return states[root];
}

// Return the text of a page without HTML entities and tags
function toPlainText(content) {
    return Html.decode(content).replace(/(<([^>]+)>)/gi, "");
}

function getKeywords(page) {
    return (page.search && page.search.keywords) || [];
}

module.exports = {
    book: {
        assets: "./assets",
        js: ["lunr.min.js", "search-lunr.js"]
    },

    hooks: {
        // Start every generation of an output from an empty index ("honkit serve" rebuilds in the same process)
        init: function () {
            if (!isWebsite(this)) return;
            states[this.output.root()] = createState(this);
        },

        // Index each page
        page: function (page) {
            if (!isWebsite(this) || page.search === false) {
                return page;
            }

            var state = getState(this);
            if (!state.searchIndexEnabled) {
                return page;
            }

            this.log.debug.ln("index page", page.path);

            var text = toPlainText(page.content);
            state.indexSize += text.length;
            if (state.indexSize > getOption(this, "maxIndexSize")) {
                this.log.warn.ln("search index is too big, indexing is now disabled");
                state.searchIndexEnabled = false;
                return page;
            }

            // Add to index
            var doc = {
                url: this.output.toURL(page.path),
                title: page.title,
                summary: page.description,
                keywords: getKeywords(page).join(" "),
                body: text
            };

            state.documentsStore[doc.url] = doc;
            addDocument(state, doc);

            return page;
        },

        // Write index to disk
        finish: function () {
            if (!isWebsite(this)) return;

            var state = getState(this);
            this.log.debug.ln("write search index");
            return this.output.writeFile(
                "search_index.json",
                JSON.stringify({
                    index: getIndex(state),
                    store: state.documentsStore
                })
            );
        }
    }
};
