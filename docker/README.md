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

You can create new image includes the plugins of your book based on honkit image.

```
FROM ghcr.io/honkit/honkit:latest

# Install the plugins listed in book.json
RUN npm install -g gitbook-plugin-hints
```

Build the image and use it instead of `ghcr.io/honkit/honkit`.

    $ docker build -t my-honkit .
    $ docker run -v `pwd`:`pwd` -w `pwd` --rm -it my-honkit honkit build

The honkit image installs HonKit globally, and HonKit looks for plugins from the place where it is installed.
So it does not load the plugins in the `node_modules` of your book.

### Custom Font

You can create new image includes custom font based on honkit image.

```
FROM ghcr.io/honkit/honkit:latest
LABEL maintainer="your@example.com"

# Install fonts
COPY fonts/custom-font /usr/share/fonts
```
