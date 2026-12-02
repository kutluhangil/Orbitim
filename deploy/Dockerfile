# Orbitim on macmini-server: nginx serves the release that deploy/build.sh wrote to the 1 TB disk.
# Pinned version, updated by hand.
FROM nginxinc/nginx-unprivileged:1.30.1-alpine
COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
