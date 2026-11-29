# Prepare your Markdown for HonKit 8

HonKit 8 will read Markdown by the rules of [CommonMark](https://commonmark.org/) and [GitHub Flavored Markdown](https://github.github.com/gfm/).
HonKit 7 reads it with an older parser, which accepts some text that CommonMark does not.

Most books need no change. Four ways of writing are read differently in a way that readers see, and HonKit 7 warns about them when it builds a book.
You can change them now: the changed text has the same output in HonKit 7.

## Find the places

`honkit build` and `honkit serve` print a warning for each place, with the file, the line and the change:

```
warn: README.md:12 "###Example" will not be a heading in HonKit 8. Add a space after "#": "### Example"
warn: SUMMARY.md:8 "[Guide](my guide.md)" will not be a link in HonKit 8. Put the address in <...>: "[Guide](<my guide.md>)"
warn: 2 places need a change before HonKit 8. Run "honkit migrate" to change them.
```

## Change them

```
$ npx honkit migrate
```

`honkit migrate` rewrites the Markdown files of the book: `SUMMARY.md`, `GLOSSARY.md`, `LANGS.md` and the pages of the summary.
It changes only these places, and lists each change. Commit your work before you run it, so that you can review the changes with `git diff`.

A file that a page includes with `{% include %}` is not a page of the summary, and it is not checked.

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

HonKit 7 keeps the space after the backtick in the code (`<code>` </code>`), HonKit 8 removes it.

### A link definition that is written twice

```markdown
[guide]: https://example.com/old    <!-- HonKit 8 uses this one -->
[guide]: guide.md                   <!-- HonKit 7 uses this one -->
```

HonKit 7 uses the last definition of a name, CommonMark uses the first. `honkit migrate` removes the definitions before the last one, so that the links keep their address.
Names are compared without case: `[Guide]` and `[guide]` are the same name.

## Other differences

The other differences are smaller. For example, task lists (`- [ ]`) become checkboxes, a bare e-mail address becomes a link, and `_` inside a word (`snake_case_name`) is not an emphasis any more.
The [README of `@honkit/markdown`](https://github.com/honkit/honkit/tree/master/packages/%40honkit/markdown#compatibility-with-honkitmarkdown-legacy) lists them.
