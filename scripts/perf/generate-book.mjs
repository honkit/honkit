#!/usr/bin/env node
/**
 * Generate a synthetic book for benchmarks.
 *
 * Usage: node scripts/perf/generate-book.mjs --pages 200 --out /tmp/synthetic-book
 *
 * The book has nested chapters in SUMMARY.md, links between pages, headings, lists, tables and code blocks,
 * so a build goes through the summary lookups, Markdown parsing and theme rendering of a real book.
 * The output is deterministic: the same options make the same files.
 */
import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";

const { values } = parseArgs({
    options: {
        pages: { type: "string", default: "200" },
        out: { type: "string" },
        "pages-per-chapter": { type: "string", default: "10" }
    }
});
if (!values.out) {
    console.error("Usage: generate-book.mjs --pages <number> --out <dir>");
    process.exit(1);
}
const pageCount = Number(values.pages);
const pagesPerChapter = Number(values["pages-per-chapter"]);
const outDir = path.resolve(values.out);

const pagePath = (index) => {
    const chapter = Math.floor(index / pagesPerChapter) + 1;
    return `chapter-${chapter}/page-${index + 1}.md`;
};

const pageContent = (index) => {
    const title = `Page ${index + 1}`;
    const prev = index > 0 ? path.posix.relative(path.posix.dirname(pagePath(index)), pagePath(index - 1)) : null;
    const next =
        index < pageCount - 1 ? path.posix.relative(path.posix.dirname(pagePath(index)), pagePath(index + 1)) : null;
    const sections = [];
    for (let section = 1; section <= 3; section++) {
        sections.push(`## Section ${section}

This is paragraph ${section} of ${title}. It has **bold**, _emphasis_, \`inline code\` and a [link to the top](#section-1).
HonKit builds this page as part of a synthetic book with ${pageCount} pages.

- item ${section}.1
- item ${section}.2
    - nested item ${section}.2.1

### Example ${section}

\`\`\`js
function page${index + 1}Section${section}(value) {
    return value * ${section};
}
\`\`\`

| Name | Value |
| ---- | ----- |
| page | ${index + 1} |
| section | ${section} |
`);
    }
    const links = [prev ? `[Previous](${prev})` : "", next ? `[Next](${next})` : ""].filter(Boolean).join(" | ");
    return `# ${title}

${links}

${sections.join("\n")}
`;
};

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });
const summary = ["# Summary", "", "* [Introduction](README.md)"];
for (let index = 0; index < pageCount; index++) {
    const file = pagePath(index);
    if (index % pagesPerChapter === 0) {
        summary.push(`* [Chapter ${Math.floor(index / pagesPerChapter) + 1}](${file})`);
    } else {
        summary.push(`    * [Page ${index + 1}](${file})`);
    }
    fs.mkdirSync(path.join(outDir, path.dirname(file)), { recursive: true });
    fs.writeFileSync(path.join(outDir, file), pageContent(index));
}
fs.writeFileSync(path.join(outDir, "README.md"), `# Synthetic book\n\nA generated book with ${pageCount} pages.\n`);
fs.writeFileSync(path.join(outDir, "SUMMARY.md"), `${summary.join("\n")}\n`);
fs.writeFileSync(path.join(outDir, "book.json"), `${JSON.stringify({ title: "Synthetic book" }, null, 2)}\n`);
console.log(`Generated ${pageCount} pages in ${outDir}`);
