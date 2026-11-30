# Docker Container

- https://github.com/honkit/honkit/pkgs/container/honkit

## Installation

    docker pull ghcr.io/honkit/honkit

## Usage

Show help 

    $ docker run -v `pwd`:`pwd` -w `pwd` --rm -it ghcr.io/honkit/honkit honkit --help

Build

    $ docker run -v `pwd`:`pwd` -w `pwd` --rm -it ghcr.io/honkit/honkit honkit build

PDF build

    $ docker run -v `pwd`:`pwd` -w `pwd` --rm -it ghcr.io/honkit/honkit honkit pdf

Serve on port 4000

    $ docker run -it --init -p 4000:4000  -v `pwd`:`pwd` -w `pwd` --rm  ghcr.io/honkit/honkit honkit serve

## Tips

### Plugins

The image installs HonKit globally (`npm install -g honkit`).
A globally installed HonKit does not load plugins from the `node_modules` of your book,
so `honkit build` fails with `Failed to load HonKit's plugin module` when the plugins are installed only in the book.

Create a new image based on the honkit image, and install the plugins of the book globally in it.

```
FROM ghcr.io/honkit/honkit:latest

# Install the plugins listed in book.json
RUN npm install -g gitbook-plugin-hints
```

Build the image and use it instead of `ghcr.io/honkit/honkit`.

    $ docker build -t my-honkit .
    $ docker run -v `pwd`:`pwd` -w `pwd` --rm -it my-honkit honkit build

### Custom Font

You can create new image includes custom font based on honkit image.

```
FROM ghcr.io/honkit/honkit:latest
LABEL maintainer="your@example.com"

# Install fonts
COPY fonts/custom-font /usr/share/fonts
```
