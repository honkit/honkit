# Raw

{% raw %}
This is not rendered: {{ book.product }} {% include "./_parts/note.md" %}
{% endraw %}

Inline: `{% raw %}{{ book.product }}{% endraw %}`

```html
{% raw %}<p>{{ page.title }}</p>{% endraw %}
```
