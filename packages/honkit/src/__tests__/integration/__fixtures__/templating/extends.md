{% extends "./_parts/base.md" %}

{% block heading %}Extends{% endblock %}

{% block body %}
The body is replaced by the page. {{ super() }}
{% endblock %}
