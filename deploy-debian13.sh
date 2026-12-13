#!/usr/bin/env bash
#
# BIMEMS deployer for Debian 13 (trixie)
# ---------------------------------------------------------------------------
# Run this script from the project root (or place it at / with the app folder
# at /System-Project). It installs Node.js, builds the Next.js app, creates a
# systemd service and an Nginx reverse proxy, then issues a Let's Encrypt
# certificate with acme.sh for the domain you enter.
#
# Usage:
#   sudo bash deploy-debian13.sh
#   sudo bash deploy-debian13.sh --domain app.example.com --email you@example.com -y
#
# Requirements: Debian 13, root access, DNS for the domain pointing at the
# server before the certificate can be issued.
# ---------------------------------------------------------------------------

set -Eeuo pipefail

APP_NAME="BIMEMS"
APP_DIR="/opt/bimems"
DATA_DIR="/var/lib/bimems"
ENV_FILE="/etc/bimems.env"
SERVICE_NAME="bimems"
SERVICE_FILE="/etc/systemd/system/${SERVICE_NAME}.service"
SERVICE_USER="bimems"
APP_PORT="${APP_PORT:-3000}"
SSL_DIR="/etc/nginx/ssl"
ACME_WEBROOT="/var/www/acme"
NGINX_SITE="/etc/nginx/sites-available/bimems.conf"
NGINX_LINK="/etc/nginx/sites-enabled/bimems.conf"

SELF="$(readlink -f "${BASH_SOURCE[0]}")"
SCRIPT_DIR="$(cd "$(dirname "$SELF")" && pwd)"

DOMAIN="${DOMAIN:-}"
EMAIL="${EMAIL:-}"
NONINTERACTIVE=0

step() { printf '\n\033[1;36m==> %s\033[0m\n' "$*"; }
info() { printf '    %s\n' "$*"; }
warn() { printf '\033[1;33m[!] %s\033[0m\n' "$*"; }
die() { printf '\033[1;31m[x] %s\033[0m\n' "$*" >&2; exit 1; }

trap 'printf "\033[1;31m[x] Deployment failed at line %s\033[0m\n" "$LINENO" >&2' ERR

# ------------------------------------------------------------------ arguments
while [[ $# -gt 0 ]]; do
  case "$1" in
    --domain)
      [[ $# -ge 2 ]] || die "--domain needs a value."
      DOMAIN="$2"; shift 2 ;;
    --email)
      [[ $# -ge 2 ]] || die "--email needs a value."
      EMAIL="$2"; shift 2 ;;
    --yes|-y) NONINTERACTIVE=1; shift ;;
    -h|--help)
      sed -n '2,20p' "$SELF"
      exit 0
      ;;
    *) die "Unknown argument: $1" ;;
  esac
done

# --------------------------------------------------------------------- root
if [[ "${EUID}" -ne 0 ]]; then
  info "Re-running with sudo..."
  exec sudo -E bash "$SELF" "$@"
fi

# --------------------------------------------------- locate the application
detect_app_src() {
  local candidates=(
    "$SCRIPT_DIR"
    "$(cd "$SCRIPT_DIR/.." && pwd)"
    "/System-Project"
    "$(pwd)"
  )
  local candidate
  for candidate in "${candidates[@]}"; do
    if [[ -f "${candidate}/package.json" && -f "${candidate}/next.config.ts" ]]; then
      printf '%s\n' "$candidate"
      return 0
    fi
  done
  return 1
}

APP_SRC="$(detect_app_src || true)"
[[ -n "$APP_SRC" ]] || die "Could not find the BIMEMS project (package.json + next.config.ts). Put the script in the project root, run it from there, or place the app at /System-Project."

# ------------------------------------------------------------------- prompts
if [[ -z "${DOMAIN}" ]]; then
  read -r -p "Domain name (e.g. app.example.com): " DOMAIN
fi
DOMAIN="$(printf '%s' "$DOMAIN" | tr '[:upper:]' '[:lower:]' | tr -d '[:space:]')"

if [[ ! "$DOMAIN" =~ ^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$ ]]; then
  die "Invalid domain: '${DOMAIN}'"
fi

if [[ -z "${EMAIL}" ]]; then
  read -r -p "ACME account email (for certificate notices): " EMAIL
fi
if [[ ! "$EMAIL" =~ ^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$ ]]; then
  die "Invalid email address: '${EMAIL}'"
fi

# Basic Debian 13 check (non-fatal).
if [[ -r /etc/os-release ]]; then
  # shellcheck disable=SC1091
  . /etc/os-release
  if [[ "${ID:-}" != "debian" || "${VERSION_ID:-}" != "13" ]]; then
    warn "This script targets Debian 13 (trixie); detected ${PRETTY_NAME:-unknown}. Continuing anyway."
  fi
fi

cat <<EOF

  Application : ${APP_NAME}
  Source      : ${APP_SRC}
  Target dir  : ${APP_DIR}
  Domain      : ${DOMAIN}
  ACME email  : ${EMAIL}
  App port    : ${APP_PORT} (localhost only)

EOF

if [[ "${NONINTERACTIVE}" -eq 0 ]]; then
  read -r -p "Continue with the deployment? [y/N] " reply
  [[ "$reply" =~ ^[Yy]$ ]] || die "Cancelled."
fi

# ----------------------------------------------------------------- packages
step "Updating apt and installing system packages"
export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y --no-install-recommends \
  curl ca-certificates gnupg2 nginx rsync openssl \
  build-essential python3 dnsutils

# -------------------------------------------------------------------- node
if ! command -v node >/dev/null 2>&1 || [[ "$(node -p 'process.versions.node.split(".")[0]')" -lt 20 ]]; then
  step "Installing Node.js 22 (NodeSource)"
  if curl -fsSL https://deb.nodesource.com/setup_22.x | bash -; then
    apt-get install -y nodejs
  else
    warn "NodeSource setup failed; falling back to the Debian nodejs package."
    apt-get install -y nodejs npm
  fi
fi

NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
[[ "$NODE_MAJOR" -ge 20 ]] || die "Node.js 20+ is required (found $(node -v))."
info "Node $(node -v) / npm $(npm -v)"

# ------------------------------------------------------------ service user
step "Creating service user and directories"
if ! id -u "$SERVICE_USER" >/dev/null 2>&1; then
  useradd --system --home "$APP_DIR" --shell /usr/sbin/nologin "$SERVICE_USER"
fi
mkdir -p "$APP_DIR" "$DATA_DIR" "$SSL_DIR" "$ACME_WEBROOT"
chown -R "$SERVICE_USER:$SERVICE_USER" "$APP_DIR" "$DATA_DIR"
chown -R www-data:www-data "$ACME_WEBROOT"

# ------------------------------------------------------------------- deploy
step "Copying application files to ${APP_DIR}"
if [[ "$APP_SRC" != "$APP_DIR" ]]; then
  rsync -a --delete \
    --exclude '.git' \
    --exclude 'node_modules' \
    --exclude '.next' \
    --exclude 'data' \
    --exclude 'artifacts' \
    --exclude '.env*' \
    "${APP_SRC}/" "${APP_DIR}/"
else
  info "Source is already ${APP_DIR}; skipping the copy step."
fi

step "Installing dependencies and building the application"
cd "$APP_DIR"
export NEXT_TELEMETRY_DISABLED=1
if [[ -f package-lock.json ]]; then
  npm ci || npm install
else
  npm install
fi
npm run build

chown -R "$SERVICE_USER:$SERVICE_USER" "$APP_DIR"

# ------------------------------------------------------------------ env file
step "Writing environment file"
SESSION_SECRET=""
if [[ -f "$ENV_FILE" ]]; then
  SESSION_SECRET="$(grep -E '^SESSION_SECRET=' "$ENV_FILE" | head -n1 | cut -d= -f2- || true)"
fi
if [[ -z "$SESSION_SECRET" ]]; then
  SESSION_SECRET="$(openssl rand -hex 32)"
fi

cat > "$ENV_FILE" <<EOF
NODE_ENV=production
SESSION_SECRET=${SESSION_SECRET}
BUILDCORE_DB_PATH=${DATA_DIR}/buildcore.db
EOF
chmod 600 "$ENV_FILE"
chown root:root "$ENV_FILE"

# ------------------------------------------------------------------ systemd
step "Creating systemd service"
cat > "$SERVICE_FILE" <<EOF
[Unit]
Description=${APP_NAME} web application
After=network.target

[Service]
Type=simple
User=${SERVICE_USER}
Group=${SERVICE_USER}
WorkingDirectory=${APP_DIR}
EnvironmentFile=${ENV_FILE}
Environment=NODE_ENV=production
ExecStart=/usr/bin/npm start -- -p ${APP_PORT}
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
EOF

systemctl daemon-reload
systemctl enable --now "$SERVICE_NAME"

# --------------------------------------------------------- nginx bootstrap
step "Configuring Nginx (HTTP bootstrap for ACME)"
cat > "$NGINX_SITE" <<EOF
server {
    listen 80;
    listen [::]:80;
    server_name ${DOMAIN};

    location /.well-known/acme-challenge/ {
        root ${ACME_WEBROOT};
    }

    location / {
        return 301 https://\$host\$request_uri;
    }
}
EOF
ln -sf "$NGINX_SITE" "$NGINX_LINK"
rm -f /etc/nginx/sites-enabled/default
nginx -t
systemctl enable --now nginx
systemctl reload nginx

# -------------------------------------------------------------------- acme
step "Installing acme.sh"
export HOME="/root"
ACME="$HOME/.acme.sh/acme.sh"
if [[ ! -x "$ACME" ]]; then
  curl -fsSL https://get.acme.sh | sh -s email="$EMAIL"
fi
[[ -x "$ACME" ]] || die "acme.sh installation failed."
"$ACME" --set-default-ca --server letsencrypt >/dev/null 2>&1 || true

step "Issuing Let's Encrypt certificate for ${DOMAIN}"
info "Make sure ${DOMAIN} resolves to this server and port 80 is reachable."
EXISTING_CERT="$(find "$HOME/.acme.sh" -maxdepth 2 -type f -name "${DOMAIN}.cer" 2>/dev/null | head -n1 || true)"
if [[ -n "$EXISTING_CERT" ]]; then
  info "Existing certificate found; skipping issuance."
else
  "$ACME" --issue -d "$DOMAIN" -w "$ACME_WEBROOT" --server letsencrypt
fi

step "Installing certificate into Nginx"
mkdir -p "$SSL_DIR"
"$ACME" --install-cert -d "$DOMAIN" \
  --key-file "${SSL_DIR}/${DOMAIN}.key" \
  --fullchain-file "${SSL_DIR}/${DOMAIN}.crt" \
  --reloadcmd "systemctl reload nginx"

# --------------------------------------------------------------- final nginx
step "Writing final HTTPS Nginx configuration"
cat > "$NGINX_SITE" <<EOF
server {
    listen 80;
    listen [::]:80;
    server_name ${DOMAIN};

    location /.well-known/acme-challenge/ {
        root ${ACME_WEBROOT};
    }

    location / {
        return 301 https://\$host\$request_uri;
    }
}

server {
    listen 443 ssl;
    listen [::]:443 ssl;
    http2 on;
    server_name ${DOMAIN};

    ssl_certificate     ${SSL_DIR}/${DOMAIN}.crt;
    ssl_certificate_key ${SSL_DIR}/${DOMAIN}.key;
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_session_cache shared:SSL:10m;
    ssl_session_timeout 1d;

    client_max_body_size 10m;

    location / {
        proxy_pass http://127.0.0.1:${APP_PORT};
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_read_timeout 120s;
    }
}
EOF

nginx -t
systemctl reload nginx

# ---------------------------------------------------------------- firewall
if command -v ufw >/dev/null 2>&1 && ufw status 2>/dev/null | grep -q "Status: active"; then
  step "Opening HTTP/HTTPS in ufw"
  ufw allow 'Nginx Full' || true
fi

# ------------------------------------------------------------- health check
step "Checking the application"
healthy=0
for _ in $(seq 1 30); do
  if curl -fsS -o /dev/null "http://127.0.0.1:${APP_PORT}/login"; then
    healthy=1
    break
  fi
  sleep 1
done
if [[ "$healthy" -eq 1 ]]; then
  info "Application is responding on port ${APP_PORT}."
else
  warn "Application did not respond yet. Check: journalctl -u ${SERVICE_NAME} -n 80 --no-pager"
fi

printf '\n\033[1;32mDeployment complete.\033[0m\n\n'

cat <<EOF
  URL              https://${DOMAIN}
  App service      systemctl status ${SERVICE_NAME}
  App logs         journalctl -u ${SERVICE_NAME} -f
  Nginx config     ${NGINX_SITE}
  Database         ${DATA_DIR}/buildcore.db
  Env file         ${ENV_FILE}
  Certificate      acme.sh (auto-renews via its cron job)

The database is created and seeded on the first request.

EOF
