#!/bin/zsh
# Deploys Orbitim to macmini-server behind Cloudflare Tunnel: orbitim -> https://orbitim.kutluhangil.dev.
# The bundle is built on the server from GitHub main into /srv/data/apps/orbitim (1 TB disk);
# a nightly cron repeats the build so the NASA/JPL snapshots stay fresh, like the Pages workflow.
# Push to main first: the server builds what is on GitHub, not this working tree.
set -euo pipefail

repo=${0:A:h:h}
host=kutluhan@macmini-server
dir=/srv/data/apps/orbitim
[[ -f $repo/deploy/tunnel.env ]] || { echo "deploy/tunnel.env missing (sunucu-yayin skill, step 2)" >&2; exit 1; }

echo "→ macmini-server: installing the build scripts into $dir"
ssh $host "mkdir -p $dir/releases"
scp -q "$repo/deploy/build.sh" "$repo/deploy/run-build.sh" "$host:$dir/"
if [[ -f $repo/deploy/.env ]]; then
  scp -q "$repo/deploy/.env" "$host:$dir/.env"
  ssh $host "chmod 600 $dir/.env"
fi

echo "→ macmini-server: nightly rebuild at 09:15 TSİ (after the 06:00 UTC data updates)"
ssh $host "crontab -l 2>/dev/null | sed '/# >>> orbitim/,/# <<< orbitim/d' > /tmp/orbitim.cron
cat >> /tmp/orbitim.cron <<'CRON'
# >>> orbitim (Orbitim scripts/deploy-server.sh yazar; elle düzenleme)
15 9 * * * $dir/run-build.sh > $dir/build.log 2>&1
# <<< orbitim
CRON
crontab /tmp/orbitim.cron && rm /tmp/orbitim.cron"

echo "→ macmini-server: building the site from GitHub main"
ssh $host "$dir/run-build.sh"

echo "→ macmini-server: starting nginx + tunnel"
docker --context macmini compose -f "$repo/deploy/compose.yaml" up -d --build

for i in {1..20}; do
  if curl -fsS --max-time 5 https://orbitim.kutluhangil.dev/health >/dev/null 2>&1; then
    echo "live: https://orbitim.kutluhangil.dev"
    exit 0
  fi
  sleep 3
done
echo "health check failed; logs: docker --context macmini logs orbitim-cloudflared-1 | tail" >&2
exit 1
