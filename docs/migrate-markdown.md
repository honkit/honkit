# Migrate your Markdown to HonKit 8

HonKit 8 reads Markdown by the rules of [CommonMark](https://commonmark.org/) and [GitHub Flavored Markdown](https://github.github.com/gfm/).
HonKit 7 reads it with an older parser, which accepts some text that CommonMark does not.

Most books need no change. Four ways of writing are read differently in a way that readers see.
`honkit migrate` rewrites them, in HonKit 7.3 or later and in HonKit 8. The changed text has the same output in both versions.

## Before the update, with HonKit 7

Update to the latest HonKit 7 first. `honkit build` and `honkit serve` print a warning for each place, with the file, the line and the change:

```
warn: README.md:12 "###Example" will not be a heading in HonKit 8. Add a space after "#": "### Example"
warn: SUMMARY.md:8 "[Guide](my guide.md)" will not be a link in HonKit 8. Put the address in <...>: "[Guide](<my guide.md>)"
warn: 2 places need a change before HonKit 8. Run "honkit migrate" to change them.
```

Change them with the command:

```
$ npx honkit migrate
```

`honkit migrate` rewrites the Markdown files of the book: `SUMMARY.md`, `GLOSSARY.md`, `LANGS.md` and the pages of the summary.
It changes only these places, and lists each change. Commit your work before you run it, so that you can review the changes with `git diff`.

A file that a page includes with `{% include %}` is not a page of the summary, and it is not checked.

When the build has no warning, update to HonKit 8.

## After the update, with HonKit 8

1. Update `honkit` to version 8. It needs a newer Node.js than HonKit 7: see [Setup](setup.md).
2. Run `npx honkit migrate`, if you did not run it with HonKit 7. It changes the same places.
3. Build the book and look at the warnings. HonKit 8 warns about one case: a link that is not read as a link, because its address has a space.

    ```
    warn: SUMMARY.md:8 "[Guide](my guide.md)" is not a link in CommonMark. Put the address in <...>: "[Guide](<my guide.md>)"
    warn: 1 link is not read as a link. Run "honkit migrate" to change it.
    ```

4. Look at the pages that use the ways of writing in [Other differences](#other-differences).

### Keep the parser of HonKit 7

A book that can not be changed now can keep the old parser. HonKit 8 does not include it, so install the package in the book and choose it in `book.json`:

```
$ npm install --save-dev @honkit/markdown-legacy
```

```json
{
    "markdown": {
        "parser": "legacy"
    }
}
```

The old parser gets no new features and no fixes. Use it as a step of the migration.

## What changes

### A heading needs a space after `#`

```markdown
#Title        <!-- HonKit 7: heading, HonKit 8: paragraph -->
# Title       <!-- heading in both -->
```

CommonMark reads `#Title` as text, so that `#hashtag` and `#123` at the start of a line are not headings.
The closing `#` of a heading needs a space too: `## Title ##`.

### A link address with spaces needs angle brackets

```markdown
[Guide](my guide.md)      <!-- HonKit 7: link, HonKit 8: text -->
[Guide](<my guide.md>)    <!-- link in both -->
[Guide](my%20guide.md)    <!-- link in both -->
```

The same rule applies to images and to `SUMMARY.md`. In `SUMMARY.md`, an entry that is not a link has no page.

### A backtick in a `<code>` tag starts inline code

```markdown
A <code>`</code> starts a template literal, and `\n` is a line break.
```

HonKit 7 reads the `<code>` tag first, so the backtick in it is text.
CommonMark reads the backtick in the tag and the next backtick of the paragraph as inline code. `</code>` is then a part of that code, and the `<code>` tag is not closed: the rest of the page can become code.

Write it as inline code: two backticks and a space on each side. HonKit 7 warns only when the paragraph has another backtick.

```markdown
A `` ` `` starts a template literal, and `\n` is a line break.
```

HonKit 7 keeps the space after the backtick in the code, so the code is one space wider there. HonKit 8 removes it.
When the book has to look the same in HonKit 7, write `<code>&#96;</code>`: both versions show a backtick without a space.

### A link definition that is written twice

```markdown
[guide]: https://example.com/old    <!-- HonKit 8 uses this one -->
[guide]: guide.md                   <!-- HonKit 7 uses this one -->
```

HonKit 7 uses the last definition of a name, CommonMark uses the first. `honkit migrate` removes the definitions before the last one, so that the links keep their address.
Names are compared without case: `[Guide]` and `[guide]` are the same name.

## Other differences

The other differences are smaller. For example, task lists (`- [ ]`) become checkboxes, a bare e-mail address becomes a link, and `_` inside a word (`snake_case_name`) is not an emphasis any more.
The line that closes a fenced code block has only the fence: text followed by ` ``` ` on the same line does not close the block.
The [README of `@honkit/markdown`](https://github.com/honkit/honkit/tree/master/packages/%40honkit/markdown#compatibility-with-honkitmarkdown-legacy) lists them.
