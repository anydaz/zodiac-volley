#!/usr/bin/env bash
# Install dependencies and (re)start the production game server from the current checkout.
# Run as root on the VPS:  cd /opt/zodiac-volley && git pull && apps/server/deploy/deploy.sh
# Restarting waits for running matches to finish (up to 4 minutes); new players can join again
# once the new process is up.
set -euo pipefail

APP_DIR=/opt/zodiac-volley
NODE_VERSION=26.14.0
PNPM_VERSION=12.26.0 # keep in step with "packageManager" in package.json
NODE_DIR="$APP_DIR/.node"
SNIPPETS=/etc/nginx/default-site.d
cd "$APP_DIR"

if [[ "$("$NODE_DIR/bin/node" --version 2>/dev/null)" != "v$NODE_VERSION" ]]; then
  echo "== node v$NODE_VERSION"
  tarball="node-v$NODE_VERSION-linux-x64.tar.xz"
  tmp=$(mktemp -d)
  curl -fsSL -o "$tmp/$tarball" "https://nodejs.org/dist/v$NODE_VERSION/$tarball"
  curl -fsSL -o "$tmp/SHASUMS256.txt" "https://nodejs.org/dist/v$NODE_VERSION/SHASUMS256.txt"
  (cd "$tmp" && grep " $tarball\$" SHASUMS256.txt | sha256sum -c -)
  rm -rf "$NODE_DIR" && mkdir -p "$NODE_DIR"
  tar -xJf "$tmp/$tarball" -C "$NODE_DIR" --strip-components=1
  rm -rf "$tmp"
fi
export PATH="$NODE_DIR/bin:$PATH"
if [[ "$(pnpm --version 2>/dev/null)" != "$PNPM_VERSION" ]]; then
  npm install --global --no-audit --no-fund "pnpm@$PNPM_VERSION"
fi

echo "== dependencies (server, sim, protocol)"
pnpm install --frozen-lockfile --prod --filter '@zodiac/server...'

id zodiac >/dev/null 2>&1 || useradd --system --home "$APP_DIR" --shell /usr/sbin/nologin zodiac
chown -R zodiac:zodiac "$APP_DIR"

echo "== services"
cp apps/server/deploy/zodiac-volley.service /etc/systemd/system/
mkdir -p "$SNIPPETS"
cp apps/server/deploy/nginx.conf "$SNIPPETS/zodiac-volley.conf"
nginx -t
systemctl daemon-reload
systemctl enable zodiac-volley
systemctl restart zodiac-volley
systemctl reload nginx

echo "== health"
for _ in $(seq 1 30); do
  curl -fsS http://127.0.0.1/zodiac/healthz && echo && exit 0
  sleep 2
done
echo "health check failed: journalctl -u zodiac-volley -n 50" >&2
exit 1
