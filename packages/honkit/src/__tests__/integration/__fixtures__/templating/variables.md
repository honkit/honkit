---
description: Variables of book.json and of the page
custom: a value from the front matter
---

# Variables

- book.product: {{ book.product }}
- book.version: {{ book.version }}
- book.links.home: {{ book.links.home }}
- page.title: {{ page.title }}
- page.description: {{ page.description }}
- page.custom: {{ page.custom }}
- file.path: {{ file.path }}
- config.title: {{ config.title }}
- undefined variable: "{{ book.notDefined }}"

## Loop and condition

{% for feature in book.features %}
- feature {{ loop.index }}: {{ feature | upper }}
{% endfor %}

{% if book.version == "1.2.3" %}The version matches.{% else %}The version does not match.{% endif %}

{% set local = "a variable set in the page" %}
Local: {{ local }}
