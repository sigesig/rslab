#!/usr/bin/env bash
# Fetches and builds the pinned OldSchoolSDK engine and cache reader into sim/.deps.
# OldSchoolSDK is GPL-3 (github.com/OldSchoolSDK/osrs-sdk); osrscachereader is BSD-2.
set -euo pipefail

SDK_REPO=https://github.com/OldSchoolSDK/osrs-sdk.git
SDK_SHA=c7d9693ab2d6dacb533506700b46987525869410
READER_REPO=https://github.com/Supalosa/osrscachereader.git
READER_SHA=423cef6020d9172cb70bc541f373b86d4361d561

here="$(cd "$(dirname "$0")/.." && pwd)"
deps="$here/.deps"
mkdir -p "$deps"

fetch() {
    local repo=$1 sha=$2 dir=$3
    if [ ! -d "$dir/.git" ]; then
        git init -q "$dir"
        git -C "$dir" remote add origin "$repo"
    fi
    if [ "$(git -C "$dir" rev-parse HEAD 2>/dev/null || true)" != "$sha" ]; then
        git -C "$dir" fetch -q --depth 1 origin "$sha"
        git -C "$dir" checkout -q --force "$sha"
        git -C "$dir" clean -qfdx -e node_modules
    fi
}

fetch "$READER_REPO" "$READER_SHA" "$deps/osrscachereader"
fetch "$SDK_REPO" "$SDK_SHA" "$deps/osrs-sdk"

for patch in "$here"/patches/osrs-sdk-*.patch; do
    git -C "$deps/osrs-sdk" apply --whitespace=nowarn "$patch"
done

(cd "$deps/osrscachereader" && npm ci --ignore-scripts --no-audit --no-fund)
(cd "$deps/osrs-sdk" && npm ci --ignore-scripts --no-audit --no-fund && npm run build)
echo "OldSchoolSDK $SDK_SHA ready in $deps"
