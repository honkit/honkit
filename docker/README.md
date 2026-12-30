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

    $ docker run -it --init -p 4000:4000  -v `pwd`:`pwd` -w `pwd` --rm  ghcr.io/honkit/honkit honkit serve --host 0.0.0.0

`--host 0.0.0.0` lets the browser outside of the container reach the server. It needs HonKit 8.2.0 or later.

## Tips

### Plugins

The honkit image installs HonKit globally, and HonKit looks for plugins from the place where it is installed.
So it does not load the plugins in the `node_modules` of your book.

Install the plugins from the `package.json` of your book into a directory of the container,
and tell the directory to HonKit with `NODE_PATH`. This does not change the directory of your book.

    $ docker run -v `pwd`:`pwd` -w `pwd` --rm -it ghcr.io/honkit/honkit sh -c \
        'mkdir /tmp/deps && cp package.json package-lock.json /tmp/deps && npm ci --prefix /tmp/deps && NODE_PATH=/tmp/deps/node_modules honkit build'

To install the plugins only once, create new image based on honkit image.

```
FROM ghcr.io/honkit/honkit:latest

# Install the plugins of the book from package.json
WORKDIR /deps
COPY package.json package-lock.json ./
RUN npm ci
ENV NODE_PATH=/deps/node_modules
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
