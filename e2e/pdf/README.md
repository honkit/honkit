# PDF tests

These tests build `book/` with `honkit pdf` and calibre, and check what a reader of the PDF sees: the text, the links, the bookmarks, the header, the footer and the page size.
They do not compare images, because the rendering changes a little with every version of calibre.

They find changes of calibre that break the PDF of HonKit. For example, calibre 4 changed how it reads the header, the footer and the bookmarks ([#117](https://github.com/honkit/honkit/issues/117)).

## Run

CI runs them with calibre of the Docker image (`docker/Dockerfile`), in the `docker-image` job.
`.github/workflows/update-calibre.yml` runs them with the latest calibre before it makes a pull request to update the image.

To run them with `ebook-convert` of your machine:

```sh
pnpm install
pnpm run build
pnpm --filter @honkit/e2e run test:pdf
```

To run them with calibre of the Docker image:

```sh
docker build -t testing --build-arg NODE_VERSION=24 ./docker
./e2e/pdf/run-in-docker.sh testing
```

- `PDF_TEST_OUTPUT=<directory>` keeps the generated files.
- As root on Linux, set `QTWEBENGINE_DISABLE_SANDBOX=1`.
