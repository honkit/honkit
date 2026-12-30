ARG NODE_VERSION
# calibre 9.20 and later need glibc 2.38, which Debian 12 (bookworm) does not have
FROM node:${NODE_VERSION}-trixie

LABEL maintainer="azu <azuciao@gmail.com>"
LABEL Description="Docker Container for HonKit"

# .github/workflows/update-calibre.yml updates these two lines
# The checksum is the one that the installer of calibre checks: https://code.calibre-ebook.com/tarball-info/x86_64
ARG CALIBRE_VERSION=9.21.0
ARG CALIBRE_SHA512=__CALIBRE_SHA512__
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
ENV PACKAGE_VERSION ${PACKAGE_VERSION:-latest}
RUN npm install -g honkit@${PACKAGE_VERSION}

ENV PATH=/usr/lib/node_modules/.bin:$PATH
