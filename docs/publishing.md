# Publishing your book

HonKit builds a static website by default. Publish the output directory (`_book` unless you specify another path) to GitHub Pages, Netlify, or any static file host.

First install HonKit in your book project and add a build script:

```json
{
  "scripts": {
    "build": "honkit build"
  }
}
```

You can also pass the book source and output directories explicitly:

```sh
npx honkit build . _book
```

## GitHub Pages

1. In your repository, open **Settings → Pages** and select **GitHub Actions** as the source.
2. Add `.github/workflows/publish.yml` with the following workflow.
3. Push to the `main` branch (or change the branch filter to match your repository).

```yaml
name: Publish book

on:
  push:
    branches: [main]
  workflow_dispatch:

permissions:
  contents: read
  pages: write
  id-token: write

concurrency:
  group: pages
  cancel-in-progress: false

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v6
      - uses: actions/setup-node@v6
        with:
          node-version: 22
          cache: npm
      - run: npm ci
      - run: npm run build
      - uses: actions/configure-pages@v6
      - uses: actions/upload-pages-artifact@v5
        with:
          path: _book

  deploy:
    needs: build
    runs-on: ubuntu-latest
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    steps:
      - id: deployment
        uses: actions/deploy-pages@v5
```

Use `npm install` instead of `npm ci` if your project does not commit a `package-lock.json`. For pnpm or Yarn projects, replace the setup-node cache and install command with the corresponding package-manager setup.

If the book is in a subdirectory, set the working directory for the install and build steps and point `upload-pages-artifact` at the resulting `_book` directory.

## Netlify

Set the build command to `npm run build` and the publish directory to `_book`. Netlify can detect these settings from `netlify.toml`:

```toml
[build]
  command = "npm run build"
  publish = "_book"

[build.environment]
  NODE_VERSION = "22"
```

## Other static hosts

Run `npm run build` and upload the contents of `_book` to your host. For services that ask for a build command and output directory, use `npm run build` and `_book`.
