# Security Policy

## Supported versions

Security fixes are released for the latest major version of HonKit.

## Reporting a vulnerability

Report a vulnerability privately with [Report a vulnerability](https://github.com/honkit/honkit/security/advisories/new).
Do not open a public issue or a pull request for it.

Before you report, read the security model below. A report is useful when it shows the steps to reproduce,
and who can attack whom: a tool or an AI that only points at a line of code is not enough.

## Security model

HonKit is a static site generator. It reads a book on your machine and writes HTML files (or an ebook).
The output has no server side code.

### The book is trusted, like source code

A book is a program for HonKit, not data. Building a book runs code that the author of the book wrote:

- `book.js` is a Node.js module.
- Plugins are Node.js modules. They are loaded from the place where HonKit is installed.
- Pages and layouts are [Nunjucks](https://mozilla.github.io/nunjucks/) templates. Nunjucks is not a sandbox:
  a template can run any JavaScript.
- A page can include files, clone a git repository (`{% include "git+https://..." %}`) and
  download remote images (ebook output).

So **build only a book that you trust**, as you would run `npm install` or `make` only in a project that you trust.
To build a book of someone else, such as a pull request from a fork, use an environment without secrets
(for example, the `pull_request` event of GitHub Actions and not `pull_request_target`).

The followings are how HonKit works, and are not vulnerabilities:

- The content of the book (Markdown, AsciiDoc, HTML, `book.json`, `book.js`, templates, plugins) runs code,
  reads files or sends requests at build time.
- The content of the book puts HTML or JavaScript in the output. HonKit does not sanitize the book:
  an author can write `<script>` in a page on purpose. This includes SVG images that are embedded into an ebook.
- A very large or deeply nested input makes the build slow or run out of memory.
- A known vulnerability of a dependency that HonKit does not reach with the input of an attacker.
  Updates of dependencies are welcome as normal pull requests.

### What we treat as a vulnerability

- A reader of a built book can be attacked through HonKit's own code, without the author writing the attack in the book.
  For example, a URL of a built page that runs a script in the browser of a reader (cross-site scripting in the theme or the search).
- `honkit serve` gives someone on the network more than the built book, such as files outside the output folder.
- A published package or Docker image of HonKit has code that is not from this repository.

### `honkit serve`

`honkit serve` is a preview server for development. By default it listens on all network interfaces, and serves the built book
to anyone who can reach the port. Use `honkit serve --host 127.0.0.1` to listen only on your machine.
The next major version will do so by default.

Do not use `honkit serve` to publish a book.
