# Generating eBooks and PDFs

HonKit can generate a website, but can also output content as ebook (ePub, Mobi, PDF).

```
# Generate a PDF file
$ honkit pdf ./ ./mybook.pdf

# Generate an ePub file
$ honkit epub ./ ./mybook.epub

# Generate a Mobi file
$ honkit mobi ./ ./mybook.mobi
```

### Installing ebook-convert

`ebook-convert` is required to generate ebooks (epub, mobi, pdf).

##### OS X

Download the [Calibre application](https://calibre-ebook.com/download). After moving the `calibre.app` to your Applications folder create a symbolic link to the ebook-convert tool:

```
$ sudo ln -s /Applications/calibre.app/Contents/MacOS/ebook-convert /usr/local/bin
```

You can replace `/usr/bin` with any directory that is in your $PATH.

### Cover

Covers are used for all the ebook formats.

To provide a cover, place a **`cover.jpg`** file at the root directory of your book. Adding a **`cover_small.jpg`** will specify a smaller version of the cover. The cover should be a **JPEG** file.

A good cover should respect the following guidelines:

* Size of 1800x2360 pixels for `cover.jpg`, 200x262 for `cover_small.jpg`
* No border
* Clearly visible book title
* Any important text should be visible in the small version

### Options

`pdf` in `book.json` has the common settings of a PDF, such as the paper size and the margins. `ebookConvert` passes any other option to `ebook-convert`. See [Configuration](config.md#ebook-convert-options).

### Header and footer of the PDF {#header-and-footer}

To change the header and the footer, put `_layouts/ebook/pdf_header.html` and `_layouts/ebook/pdf_footer.html` in your book:

{% raw %}

```html
{% extends template.self %}

{% block body %}
<div>
    <div class="pdf-header">{{ page.title }}</div>
</div>
{% endblock %}
```

{% endraw %}

calibre 4 and later use only the first element of the body, and make it a flex container that has the height of the page margin. Put everything in one element, as in this example.

### Stylesheet of your own for the PDF {#print-stylesheet}

A stylesheet at `styles/print.css` (`styles.print` in `book.json`) replaces the default stylesheet of the PDF. The bookmarks and the header use the position of the `.book-chapter` element at the top of each page. calibre 4 and later cannot find the position of an element with `display: none`, and then all the bookmarks go to the first page. To hide this element, use these styles:

```css
.page .book-chapter {
    display: block;
    height: 0;
    margin: 0;
    padding: 0;
    overflow: hidden;
    visibility: hidden;
}
```
