#!/bin/sh
# Run the PDF tests with HonKit of this repository and calibre of a Docker image.
# Usage: run-in-docker.sh <image>
set -eu
root=$(cd "$(dirname "$0")/../.." && pwd)
mkdir -p "$root/e2e/pdf/output"
# The image has no Japanese font. Without a font, the PDF has no text to check for Japanese characters.
docker run --rm -v "$root:$root" -w "$root/e2e" -e PDF_TEST_OUTPUT="$root/e2e/pdf/output" "$1" \
    sh -c "apt-get update -qq && apt-get install -qq -y --no-install-recommends fonts-ipafont-gothic >/dev/null && node --test pdf/pdf.test.mjs"
