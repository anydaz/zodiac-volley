#!/usr/bin/env bash
# Install dependencies and (re)start the production game server from the current checkout.
# Run as root on the VPS:  cd /opt/zodiac-volley && git pull && sudo apps/server/deploy/deploy.sh
# The first run also installs nginx and certbot and gets the TLS certificate; GAME_HOST must
# already resolve to this machine. Restarting waits for running matches to finish (up to
# 4 minutes); new players can join again once the new process is up.
set -euo pipefail

APP_DIR=/opt/zodiac-volley
GAME_HOST=${GAME_HOST:-game.andydarmawan.com}
CERT_EMAIL=${CERT_EMAIL:-}
NODE_VERSION=26.14.0
PNPM_VERSION=12.26.0 # keep in step with "packageManager" in package.json
NODE_DIR="$APP_DIR/.node"
SITE=/etc/nginx/sites-available/zodiac-volley
cd "$APP_DIR"

if ! command -v nginx >/dev/null || ! command -v certbot >/dev/null; then
  echo "== nginx, certbot"
  apt-get update -q
  apt-get install -y -q nginx certbot curl xz-utils
fi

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

echo "== certificate for $GAME_HOST"
mkdir -p /var/www/certbot
rm -f /etc/nginx/sites-enabled/default
if [[ ! -f "/etc/letsencrypt/live/$GAME_HOST/fullchain.pem" ]]; then
  # Port 80 only, so nginx starts without the certificate and can answer the ACME challenge.
  sed -n '1,/^}/p' apps/server/deploy/nginx.conf | sed "s/GAME_HOST/$GAME_HOST/g" > "$SITE"
  ln -sf "$SITE" /etc/nginx/sites-enabled/zodiac-volley
  nginx -t && systemctl reload nginx
  email_args=(--register-unsafely-without-email)
  [[ -n "$CERT_EMAIL" ]] && email_args=(--email "$CERT_EMAIL")
  certbot certonly --webroot -w /var/www/certbot -d "$GAME_HOST" --agree-tos -n "${email_args[@]}"
fi
# certbot's timer renews the certificate; nginx picks the new one up on reload.
install -D -m 755 /dev/stdin /etc/letsencrypt/renewal-hooks/deploy/reload-nginx <<'HOOK'
#!/bin/sh
systemctl reload nginx
HOOK

echo "== services"
sed "s/GAME_HOST/$GAME_HOST/g" apps/server/deploy/nginx.conf > "$SITE"
ln -sf "$SITE" /etc/nginx/sites-enabled/zodiac-volley
cp apps/server/deploy/zodiac-volley.service /etc/systemd/system/
nginx -t
systemctl daemon-reload
systemctl enable zodiac-volley
systemctl restart zodiac-volley
systemctl reload nginx

echo "== health"
for _ in $(seq 1 30); do
  curl -fsS "https://$GAME_HOST/healthz" && echo && exit 0
  sleep 2
done
echo "health check failed: journalctl -u zodiac-volley -n 50" >&2
exit 1
