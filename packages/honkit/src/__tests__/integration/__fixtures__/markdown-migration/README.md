#Introduction

A link to [the page](page with space.md) and an image ![logo](my logo.png).

##Closed heading##

- #1782 in a list is not reported

```
#not a heading
[not a link](a b.md)
```

Inline code `[x](a b.md)` and a template {{ "[y](c d.md)" }} are not reported.

A <code>`</code> starts a template literal, and `\n` is a line break.

See [the guide][guide].

[guide]: https://example.com/old
[guide]: fine.md
