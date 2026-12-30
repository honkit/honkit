ARG NODE_VERSION
# calibre 9.20 and later need glibc 2.38, which Debian 12 (bookworm) does not have
FROM node:${NODE_VERSION}-trixie

LABEL maintainer="azu <azuciao@gmail.com>"
LABEL Description="Docker Container for HonKit"

# .github/workflows/update-calibre.yml updates these two lines
# Checksums: https://calibre-ebook.com/signatures
ARG CALIBRE_VERSION=9.21.0
ARG CALIBRE_SHA512=392525a7a29c96c58e81ba427fe005f92ed31d43012f98ea2005d6b9f963e2d99c88543300ae1cfb48b33bcdc0fbd080fa9fa3c0205f8c7f9dd3de060b318ffe
# Libraries that calibre and its Qt WebEngine, which makes the PDF, load from the system
# https://calibre-ebook.com/download_linux
RUN apt-get update \
 && apt-get install --no-install-recommends -y \
    ca-certificates \
    libasound2t64 \
    libegl1 \
    libgl1 \
    libnss3 \
    libopengl0 \
    libxcb-cursor0 \
    libxcomposite1 \
    libxdamage1 \
    libxfixes3 \
    libxkbcommon0 \
    libxkbfile1 \
    libxrandr2 \
    libxtst6 \
    python3 \
    wget \
    xdg-utils \
    xz-utils \
 && apt-get clean \
 && rm -rf /var/tmp/* /tmp/* /var/lib/apt/lists/*
RUN wget -nv -O /tmp/calibre.txz "https://download.calibre-ebook.com/${CALIBRE_VERSION}/calibre-${CALIBRE_VERSION}-x86_64.txz" \
 && echo "${CALIBRE_SHA512}  /tmp/calibre.txz" | sha512sum -c - \
 && mkdir -p /usr/local/calibre \
 && tar xf /tmp/calibre.txz -C /usr/local/calibre \
 && rm /tmp/calibre.txz \
 && /usr/local/calibre/calibre_postinstall
# The commands in the container run as root, and the sandbox of Qt WebEngine does not start as root
ENV QTWEBENGINE_DISABLE_SANDBOX=1
ARG PACKAGE_VERSION
ENV PACKAGE_VERSION=${PACKAGE_VERSION:-latest}
RUN npm install -g honkit@${PACKAGE_VERSION}

ENV PATH=/usr/lib/node_modules/.bin:$PATH
