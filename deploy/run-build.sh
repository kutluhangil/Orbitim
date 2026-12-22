#!/bin/sh
# Host side of the Orbitim build on macmini-server (cron and scripts/deploy-server.sh call this).
# Optional NASA_API_KEY lives in /srv/data/apps/orbitim/.env (mode 600).
set -u
dir=/srv/data/apps/orbitim
envfile=""
[ -f "$dir/.env" ] && envfile="--env-file $dir/.env"
# shellcheck disable=SC2086
docker run --rm --name orbitim-build --user 1000:1000 --memory 3g \
  -e HOME=/tmp -v "$dir:/work" $envfile node:22-alpine sh /work/build.sh
rc=$?
# Uptime Kuma alerts when a build fails and also when it never starts; a missing helper must not fail the build.
/home/kutluhan/uptime-kuma/sinyal.sh orbitim-build "$rc" || true
exit $rc
