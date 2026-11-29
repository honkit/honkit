# Include

Relative path:

{% include "./_parts/note.md" %}

Absolute path from the book root:

{% include "/_parts/note.md" %}

{% set label = "set before include" %}
{% include "./_parts/with-variable.md" %}
