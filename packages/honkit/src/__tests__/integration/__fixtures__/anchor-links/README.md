# Introduction

The anchors plugin makes the id of a heading written in HTML on several lines from its text, so the id has newlines.

<h2 id="
----multi-line-heading
--">
    Multi-line heading
</h2>

<a href="#
----multi-line-heading
--">Link with newlines</a>

<a href="other.md#
----other-heading
--">Link to a heading in another page</a>

<a href="#space in-id">Link with a space</a>

<a href="assets/
manual.txt">Link to a file with a line break in the path</a>
