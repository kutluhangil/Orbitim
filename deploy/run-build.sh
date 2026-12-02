#!/bin/sh
# Host side of the Orbitim build on macmini-server (cron and scripts/deploy-server.sh call this).
# Optional NASA_API_KEY lives in /srv/data/apps/orbitim/.env (mode 600).
set -eu
dir=/srv/data/apps/orbitim
envfile=""
[ -f "$dir/.env" ] && envfile="--env-file $dir/.env"
# shellcheck disable=SC2086
exec docker run --rm --name orbitim-build --user 1000:1000 --memory 3g \
  -e HOME=/tmp -v "$dir:/work" $envfile node:22-alpine sh /work/build.sh
