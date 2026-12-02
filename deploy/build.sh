#!/bin/sh
# Runs inside node:22-alpine on macmini-server with /work = /srv/data/apps/orbitim (1 TB disk).
# Downloads main from GitHub, refreshes the NASA/JPL/IPAC snapshots, builds the static bundle
# and swaps the `current` release symlink that nginx serves. Keeps the last two releases.
set -eu
cd /work
rel="r-$(date -u +%Y%m%d%H%M%S)"
rm -rf src && mkdir -p src releases cache/npm
wget -qO- https://codeload.github.com/kutluhangil/Orbitim/tar.gz/refs/heads/main | tar -xz -C src --strip-components=1
cd src
npm ci --cache /work/cache/npm --no-audit --no-fund --loglevel=error
node scripts/sync-snapshots.mjs || echo "snapshot refresh failed; building with the committed snapshots"
VITE_BASE_PATH=/ npm run build
mv dist "/work/releases/$rel"
cd /work/releases
ln -sfn "$rel" current.tmp && mv -f current.tmp current
ls -1d r-* | sort -r | tail -n +3 | xargs -r rm -rf
rm -rf /work/src
echo "orbitim: serving $rel"
