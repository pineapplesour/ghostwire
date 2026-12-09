#!/bin/sh
# Copy the static site into dist/ (no bundler needed).
set -e
cd "$(dirname "$0")/.."
rm -rf dist && mkdir -p dist/src dist/data
cp index.html style.css app.js dist/ && cp src/*.js dist/src/ && cp data/results.json dist/data/
echo "built dist/ ($(du -sh dist | cut -f1))"
