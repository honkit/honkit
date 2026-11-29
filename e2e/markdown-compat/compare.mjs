// Count how the HTML of a Markdown parser candidate differs from the HTML of the current
// parser (@honkit/markdown-legacy, kramed), and how many CommonMark spec examples each passes.
// It is a measuring tool for the Markdown parser replacement. It does not change any output.
//
// Usage (from the repository root, after `pnpm install`):
//   node e2e/markdown-compat/compare.mjs docs                 # compare the Markdown files under docs/
//   node e2e/markdown-compat/compare.mjs --real-world         # compare the books cloned by e2e/real-world/run.mjs
//   node e2e/markdown-compat/compare.mjs --spec               # only run the CommonMark spec examples
//   node e2e/markdown-compat/compare.mjs docs --report out.md # also write the result as Markdown
//
// How differences are counted:
// Each file is converted by both parsers. Known kinds of difference are then removed one by one
// ("neutralized") from both HTML strings. A file is "explained" when the two strings become equal,
// and the kinds that were needed are counted. A file that still differs is "unexplained" and its
// first differing part is printed, so that a new kind can be added or a bug can be found.
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { parseArgs } from "node:util";
import { fileURLToPath } from "node:url";
import { Marked } from "marked";

const require = createRequire(import.meta.url);
const { tests: specExamples } = require("commonmark-spec");
const frontMatter = require("front-matter");

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const e2eDir = path.resolve(scriptDir, "..");
const repoDir = path.resolve(e2eDir, "..");

const { values: options, positionals } = parseArgs({
    allowPositionals: true,
    options: {
        "real-world": { type: "boolean", default: false },
        spec: { type: "boolean", default: false },
        report: { type: "string" },
        candidate: { type: "string", default: "marked" },
        samples: { type: "string", default: "3" },
        "work-dir": { type: "string", default: path.join(e2eDir, ".real-world") }
    }
});

// The candidates:
// - "marked": marked with GitHub Flavored Markdown and no extension. It shows what an implementation has to cover.
// - "honkit": @honkit/markdown, the implementation that replaces kramed. Build it first (`pnpm run build`).
const marked = new Marked({ gfm: true });
const legacyToHTML = require("@honkit/markdown-legacy/lib/toHTML.js");
const candidateParsers = {
    marked: (source) => marked.parse(source),
    honkit: (source) => require("@honkit/markdown").default.page(source).content
};
if (!Object.hasOwn(candidateParsers, options.candidate)) {
    throw new Error(
        `Unknown --candidate ${options.candidate}. Known candidates: ${Object.keys(candidateParsers).join(", ")}`
    );
}
const candidates = {
    kramed: (source) => legacyToHTML.block(source),
    marked: candidateParsers[options.candidate]
};

// HonKit removes front matter with the front-matter package before it converts Markdown.
const stripFrontMatter = (source) => frontMatter(source).body;

// Apply a change only outside <pre>, because spaces and line breaks inside <pre> are shown to the reader.
const outsidePre = (html, change) =>
    html
        .split(/(<pre\b[\s\S]*?<\/pre>)/)
        .map((part, index) => (index % 2 === 1 ? part : change(part)))
        .join("");

// Characters that are markup in HTML stay as named references, so that decoding never creates a tag.
const markupReferences = { "<": "&lt;", ">": "&gt;", "&": "&amp;" };
const fromCodePoint = (codePoint) => {
    const character = codePoint > 0 && codePoint <= 0x10ffff ? String.fromCodePoint(codePoint) : "\uFFFD";
    return markupReferences[character] ?? character;
};
const decodeEntities = (html) =>
    html
        .replace(/&#39;|&#x27;|&apos;/g, "'")
        .replace(/&quot;|&#34;/g, '"')
        .replace(/&#x([0-9a-f]+);/gi, (_, hex) => fromCodePoint(parseInt(hex, 16)))
        .replace(/&#(\d+);/g, (_, dec) => fromCodePoint(Number(dec)));

// Each kind removes one known difference from both HTML strings.
// The order matters: later kinds see the result of earlier ones.
const kinds = [
    {
        name: "whitespace",
        description: "Spaces and line breaks between tags",
        apply: (html) =>
            outsidePre(html, (part) =>
                part
                    .replace(/\s+/g, " ")
                    .replace(/> </g, "><")
                    .replace(/ (<\/(?:p|li|td|th|h[1-6]|blockquote)>)/g, "$1")
                    .replace(/(<(?:p|li|td|th|blockquote)>) /g, "$1")
                    .trim()
            )
    },
    {
        name: "code-class",
        description: 'Class name of code blocks: class="lang-js" (kramed) and class="language-js" (marked)',
        apply: (html) => html.replace(/class="language-/g, 'class="lang-')
    },
    {
        name: "entities",
        description: "Characters written as character references, such as &#39; and &quot;",
        apply: decodeEntities
    },
    {
        name: "heading-id",
        description: "Heading ids: {#id} becomes the id of the heading in kramed and stays as text in marked",
        apply: (html) => html.replace(/(<h[1-6])\s+id="[^"]*"/g, "$1").replace(/\s*\{#[^}]+\}\s*(<\/h[1-6]>)/g, "$1")
    },
    {
        name: "task-list",
        description: "Task lists: - [ ] stays as text in kramed and becomes a checkbox in marked",
        apply: (html) =>
            html
                .replace(/<input\b[^>]*\bchecked\b[^>]*type="checkbox"[^>]*>\s*/g, "[x] ")
                .replace(/<input\b[^>]*type="checkbox"[^>]*>\s*/g, "[ ] ")
    },
    {
        name: "table-align",
        description: 'Table alignment: style="text-align:x" (kramed) and align="x" (marked)',
        apply: (html) => html.replace(/ style="text-align:\s*(left|right|center)"/g, ' align="$1"')
    },
    {
        name: "empty-table-body",
        description: "A table without body rows: kramed writes an empty <tbody>",
        apply: (html) => html.replace(/<tbody>\s*<\/tbody>/g, "")
    },
    {
        name: "void-tags",
        description: "Self-closing form of tags such as <br> and <hr>",
        apply: (html) => html.replace(/<(br|hr|img)([^>]*?)\s*\/>/g, "<$1$2>")
    },
    {
        name: "url-encoding",
        description: "Percent-encoding of URLs in href and src",
        apply: (html) =>
            html.replace(/\b(href|src)="([^"]*)"/g, (_, name, value) => {
                try {
                    return `${name}="${decodeURI(value)}"`;
                } catch {
                    return `${name}="${value}"`;
                }
            })
    },
    {
        name: "gt-entity",
        description: "The character > in text: kept as it is in kramed and written as &gt; in marked",
        apply: (html) => html.replace(/&gt;/g, ">")
    },
    {
        name: "email-autolink",
        description: "A bare e-mail address: stays as text in kramed and becomes a mailto: link in marked",
        apply: (html) => html.replace(/<a href="mailto:[^"]*">([^<]*)<\/a>/g, "$1")
    },
    {
        name: "list-start",
        description: "An ordered list that does not start at 1: marked writes the start attribute",
        apply: (html) => html.replace(/<ol start="\d+">/g, "<ol>")
    },
    {
        name: "loose-list-paragraph",
        description: "Whether the text of a list item is wrapped in <p>",
        apply: (html) =>
            html
                .replace(/<li><p>/g, "<li>")
                .replace(/<\/p><\/li>/g, "</li>")
                .replace(/<\/p>(<(?:ul|ol|pre)\b)/g, "$1")
    },
    {
        name: "code-block-tab",
        description: "Tabs in code blocks: kramed writes four spaces, marked keeps the tab",
        apply: (html) => insidePre(html, (part) => part.replace(/\t/g, "    "))
    },
    {
        name: "code-block-blank-line",
        description: "Lines of code blocks that hold only spaces: kramed empties them, marked keeps the spaces",
        apply: (html) =>
            insidePre(html, (part) =>
                // The first line of the code follows the opening tags directly.
                part.replace(/^(<pre\b[^>]*>(?:<code\b[^>]*>)?)[ \t]+$/m, "$1").replace(/^[ \t]+$/gm, "")
            )
    },
    {
        name: "code-span-space",
        description:
            "Spaces at the edges of inline code: kramed removes them all, CommonMark removes one from each side",
        apply: (html) =>
            outsidePre(html, (part) => part.replace(/<code>\s+/g, "<code>").replace(/\s+<\/code>/g, "</code>"))
    },
    {
        name: "paragraph-wrapping",
        description: "Whether a piece of content is wrapped in <p>, for example an HTML tag on its own line",
        apply: (html) => html.replace(/<\/?p>/g, "")
    },
    {
        name: "space-next-to-tag",
        description: "A space or line break directly before or after a tag",
        apply: (html) => outsidePre(html, (part) => part.replace(/\s+</g, "<").replace(/>\s+/g, ">").trim())
    }
];

// Features of the source that are likely to be the reason for an unexplained difference.
// They only label unexplained files; they do not change the comparison.
const sourceFeatures = [
    { name: "footnote", test: (source) => /\[\^[^\]]+\]/.test(source) },
    { name: "template-tag", test: (source) => /\{%[\s\S]*?%\}|\{\{[\s\S]*?\}\}/.test(source) },
    { name: "math", test: (source) => /\$\$/.test(source) },
    { name: "raw-html", test: (source) => /^\s*<[a-zA-Z!]/m.test(source) },
    { name: "table", test: (source) => /^\s*\|?[\s:-]*-{3,}[\s:-]*\|/m.test(source) },
    { name: "list", test: (source) => /^\s*(?:[-*+]|\d+\.)\s/m.test(source) }
];

function insidePre(html, change) {
    return html
        .split(/(<pre\b[\s\S]*?<\/pre>)/)
        .map((part, index) => (index % 2 === 1 ? change(part) : part))
        .join("");
}

// Number of tags and words that appear in only one of the two HTML strings.
// A kind is counted for a file when applying it makes this number smaller.
const tokenize = (html) => html.match(/<[^>]*>|[^<\s]+/g) ?? [];
const distance = (a, b) => {
    const counts = new Map();
    for (const token of tokenize(a)) {
        counts.set(token, (counts.get(token) ?? 0) + 1);
    }
    for (const token of tokenize(b)) {
        counts.set(token, (counts.get(token) ?? 0) - 1);
    }
    let total = 0;
    for (const count of counts.values()) {
        total += Math.abs(count);
    }
    return total;
};

const compareHTML = (baseHTML, candidateHTML) => {
    let base = baseHTML;
    let candidate = candidateHTML;
    const used = [];
    if (base === candidate) {
        return { equal: true, used, base, candidate };
    }
    for (const kind of kinds) {
        const nextBase = kind.apply(base);
        const nextCandidate = kind.apply(candidate);
        if (nextBase === nextCandidate || distance(nextBase, nextCandidate) < distance(base, candidate)) {
            // Whitespace alone is not reported as a difference.
            if (kind.name !== "whitespace") {
                used.push(kind.name);
            }
        }
        base = nextBase;
        candidate = nextCandidate;
        if (base === candidate) {
            return { equal: true, used, base, candidate };
        }
    }
    return { equal: false, used, base, candidate };
};

const firstDifference = (a, b) => {
    let index = 0;
    while (index < a.length && index < b.length && a[index] === b[index]) {
        index++;
    }
    const from = Math.max(0, index - 60);
    // Line breaks are shown as "\n" so that a sample stays on one line of the report.
    const show = (html) => html.slice(from, index + 120).replace(/\n/g, "\\n");
    return { base: show(a), candidate: show(b) };
};

const collectMarkdownFiles = (directory) => {
    const files = [];
    const walk = (current) => {
        for (const entry of readdirSync(current, { withFileTypes: true })) {
            if (entry.name === "node_modules" || entry.name.startsWith(".") || entry.name === "_book") {
                continue;
            }
            const entryPath = path.join(current, entry.name);
            if (entry.isDirectory()) {
                walk(entryPath);
            } else if (/\.(md|markdown|mdown)$/i.test(entry.name)) {
                files.push(entryPath);
            }
        }
    };
    walk(directory);
    return files.sort();
};

const compareDirectory = (name, directory) => {
    const result = {
        name,
        files: 0,
        identical: 0,
        explained: 0,
        unexplained: 0,
        failed: 0,
        kinds: {},
        features: {},
        samples: []
    };
    for (const file of collectMarkdownFiles(directory)) {
        result.files++;
        let source;
        let baseHTML;
        let candidateHTML;
        try {
            // Front matter that is not valid YAML throws here and is counted as a failed file.
            source = stripFrontMatter(readFileSync(file, "utf8"));
            baseHTML = candidates.kramed(source);
            candidateHTML = candidates.marked(source);
        } catch (error) {
            result.failed++;
            result.samples.push({ file: path.relative(directory, file), error: String(error.message).slice(0, 200) });
            continue;
        }
        const compared = compareHTML(baseHTML, candidateHTML);
        if (compared.equal && compared.used.length === 0) {
            result.identical++;
            continue;
        }
        for (const kind of compared.used) {
            result.kinds[kind] = (result.kinds[kind] ?? 0) + 1;
        }
        if (compared.equal) {
            result.explained++;
            continue;
        }
        result.unexplained++;
        const features = sourceFeatures.filter((feature) => feature.test(source)).map((feature) => feature.name);
        for (const feature of features) {
            result.features[feature] = (result.features[feature] ?? 0) + 1;
        }
        result.samples.push({
            file: path.relative(directory, file),
            features,
            ...firstDifference(compared.base, compared.candidate)
        });
    }
    return result;
};

// CommonMark spec examples. The expected HTML of the spec is compared after the same light
// normalization for every parser, so the counts are comparable between parsers.
const normalizeSpecHTML = (html) =>
    decodeEntities(
        outsidePre(html, (part) => part.replace(/\s+/g, " ").replace(/> </g, "><").trim()).replace(
            /<(br|hr|img)([^>]*?)\s*\/>/g,
            "<$1$2>"
        )
    );
// The spec writes a tab as "→" to make it visible.
const specText = (text) => text.replaceAll("\u2192", "\t");
const runSpec = () => {
    const commonmarkOnly = new Marked({ gfm: false });
    const parsers = {
        kramed: candidates.kramed,
        "marked (gfm: true)": candidates.marked,
        "marked (gfm: false)": (source) => commonmarkOnly.parse(source)
    };
    const results = {};
    for (const [name, parse] of Object.entries(parsers)) {
        let passed = 0;
        const failedSections = {};
        for (const example of specExamples) {
            let html = "";
            try {
                html = parse(specText(example.markdown));
            } catch {
                html = "";
            }
            const actual = normalizeSpecHTML(html).replace(/class="lang-/g, 'class="language-');
            if (actual === normalizeSpecHTML(specText(example.html))) {
                passed++;
            } else {
                failedSections[example.section] = (failedSections[example.section] ?? 0) + 1;
            }
        }
        results[name] = { passed, total: specExamples.length, failedSections };
    }
    return results;
};

const targets = [];
if (options["real-world"]) {
    const booksDir = path.join(path.resolve(options["work-dir"]), "books");
    if (!existsSync(booksDir)) {
        throw new Error(`${booksDir} is missing. Run \`node e2e/real-world/run.mjs\` first to clone the books.`);
    }
    for (const entry of readdirSync(booksDir, { withFileTypes: true })) {
        if (entry.isDirectory()) {
            targets.push([entry.name, path.join(booksDir, entry.name)]);
        }
    }
}
for (const positional of positionals) {
    targets.push([positional, path.resolve(repoDir, positional)]);
}

const lines = [];
const print = (line = "") => {
    lines.push(line);
    console.log(line);
};
const sampleCount = Number(options.samples);

if (targets.length > 0) {
    const results = targets.map(([name, directory]) => compareDirectory(name, directory));
    print(`## HTML compared with kramed (candidate: ${options.candidate})`);
    print();
    print("| Book | Files | Identical | Explained | Unexplained | Failed |");
    print("| --- | ---: | ---: | ---: | ---: | ---: |");
    for (const result of results) {
        print(
            `| ${result.name} | ${result.files} | ${result.identical} | ${result.explained} | ${result.unexplained} | ${result.failed} |`
        );
    }
    const sum = (key) => results.reduce((total, result) => total + result[key], 0);
    print(
        `| **Total** | ${sum("files")} | ${sum("identical")} | ${sum("explained")} | ${sum("unexplained")} | ${sum("failed")} |`
    );
    print();
    print("### Files by kind of known difference");
    print();
    print("| Kind | Files | Meaning |");
    print("| --- | ---: | --- |");
    for (const kind of kinds) {
        const count = results.reduce((total, result) => total + (result.kinds[kind.name] ?? 0), 0);
        if (count > 0) {
            print(`| ${kind.name} | ${count} | ${kind.description} |`);
        }
    }
    print();
    print("### Unexplained files by feature found in the source");
    print();
    print("| Feature | Files |");
    print("| --- | ---: |");
    for (const feature of sourceFeatures) {
        const count = results.reduce((total, result) => total + (result.features[feature.name] ?? 0), 0);
        print(`| ${feature.name} | ${count} |`);
    }
    print();
    print("### Samples of unexplained differences");
    for (const result of results) {
        for (const sample of result.samples.slice(0, sampleCount)) {
            print();
            print(`- ${result.name}/${sample.file} ${sample.features ? `(${sample.features.join(", ")})` : ""}`);
            if (sample.error) {
                print(`  - error: ${sample.error}`);
            } else {
                print(`  - kramed: \`${sample.base.replace(/`/g, "'")}\``);
                print(`  - marked: \`${sample.candidate.replace(/`/g, "'")}\``);
            }
        }
    }
    print();
}

if (options.spec || targets.length === 0) {
    const spec = runSpec();
    print("## CommonMark spec examples passed");
    print();
    print("| Parser | Passed | Total |");
    print("| --- | ---: | ---: |");
    for (const [name, result] of Object.entries(spec)) {
        print(`| ${name} | ${result.passed} | ${result.total} |`);
    }
    print();
    for (const [name, result] of Object.entries(spec)) {
        const sections = Object.entries(result.failedSections)
            .sort((a, b) => b[1] - a[1])
            .map(([section, count]) => `${section} ${count}`)
            .join(", ");
        print(`- ${name} fails in: ${sections || "none"}`);
    }
}

if (options.report) {
    writeFileSync(path.resolve(options.report), `${lines.join("\n")}\n`);
}
