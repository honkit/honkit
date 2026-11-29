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

A ** strong ** word and an *emphasis *with a space inside of the marks.

See [the guide][guide].

{% include "./parts/included.md" %}

An include tag in code is an example, and its file is not changed:

```
{% include "./parts/example.md" %}
```

Code in a list is not protected from the template, so its include tag is read and its file is changed:

- `{% include "./parts/in-list.md" %}`

[guide]: https://example.com/old
[guide]: fine.md
