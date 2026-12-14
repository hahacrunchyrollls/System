#!/usr/bin/env bash
# ---------------------------------------------------------------------------
# BIMEMS — one-shot installer for Debian 13 (trixie)
#
# Installs Node.js, nginx, a systemd service and a Let's Encrypt certificate
# for the BuildCore BIMEMS Next.js application.
#
# Safe to re-run: the SQLite database and the session secret are preserved,
# the code is refreshed and rebuilt.
#
#   sudo bash install.sh --domain app.example.com --email you@example.com
#
# Run `bash install.sh --help` for every option.
# ---------------------------------------------------------------------------
set -Eeuo pipefail

trap 'rc=$?; printf "\n[install] FAILED (exit %s) at line %s\n" "$rc" "$LINENO" >&2; exit "$rc"' ERR

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

APP_USER="bimems"
SERVICE_NAME="bimems"
APP_DIR="/opt/bimems"
STAGING_DIR="/opt/bimems-src"
DB_DIR="/var/lib/bimems"
ENV_FILE="/etc/bimems.env"
APP_PORT="3000"
NODE_MAJOR="24"

DEFAULT_REPO="hahacrunchyrollls/System"
DEFAULT_BRANCH="main"
REPO="$DEFAULT_REPO"
BRANCH="$DEFAULT_BRANCH"
TOKEN="${GITHUB_TOKEN:-}"
SOURCE=""
FORCE_DOWNLOAD=0

DOMAIN=""
EMAIL=""
ASSUME_YES=0
DO_TLS=1
DO_NGINX=1

# ---------------------------------------------------------------------------
# output helpers
# ---------------------------------------------------------------------------
log()  { printf '\n[install] %s\n' "$*"; }
info() { printf '          %s\n' "$*"; }
warn() { printf '[install] WARNING: %s\n' "$*" >&2; }
die()  { printf '[install] ERROR: %s\n' "$*" >&2; exit 1; }

usage() {
  cat <<'EOF'
Usage: sudo bash install.sh [options]

Source selection (default: this folder if it contains package.json,
otherwise a tarball from GitHub):

  --source PATH         Install from a local copy of the project
  --repo OWNER/NAME     GitHub repository (default: hahacrunchyrollls/System)
  --branch NAME         Git branch or tag (default: main)
  --token TOKEN         GitHub token, for a private repository
  --from-repo           Always download from GitHub, even if this folder
                        contains the project

Where things go:

  --user NAME           Service account (default: bimems)
  --app-dir PATH        Application directory (default: /opt/bimems)
  --db-dir PATH         Database directory (default: /var/lib/bimems)
  --port PORT           Internal port for next start (default: 3000)

Web server:

  --domain DOMAIN       Domain name for nginx + Let's Encrypt
  --email ADDRESS       Address for Let's Encrypt expiry notices
  --no-tls              Configure nginx only, no certificate
  --no-nginx            Skip nginx entirely (bring your own reverse proxy)

Other:

  --node-major N        Node.js major version to install (default: 24)
  -y, --yes             Never prompt; missing answers use defaults
  -h, --help            Show this help
EOF
}

# ---------------------------------------------------------------------------
# arguments
# ---------------------------------------------------------------------------
parse_args() {
  while [[ $# -gt 0 ]]; do
    case "$1" in
      --source)     SOURCE="${2:?--source needs a path}"; shift 2 ;;
      --repo)       REPO="${2:?--repo needs OWNER/NAME}"; shift 2 ;;
      --branch)     BRANCH="${2:?--branch needs a name}"; shift 2 ;;
      --token)      TOKEN="${2:?--token needs a value}"; shift 2 ;;
      --user)       APP_USER="${2:?--user needs a name}"; shift 2 ;;
      --app-dir)    APP_DIR="${2:?--app-dir needs a path}"; shift 2 ;;
      --db-dir)     DB_DIR="${2:?--db-dir needs a path}"; shift 2 ;;
      --port)       APP_PORT="${2:?--port needs a number}"; shift 2 ;;
      --domain)     DOMAIN="${2:?--domain needs a hostname}"; shift 2 ;;
      --email)      EMAIL="${2:?--email needs an address}"; shift 2 ;;
      --node-major) NODE_MAJOR="${2:?--node-major needs a number}"; shift 2 ;;
      --no-tls)     DO_TLS=0; shift ;;
      --no-nginx)   DO_NGINX=0; DO_TLS=0; shift ;;
      --from-repo)  FORCE_DOWNLOAD=1; shift ;;
      -y|--yes)     ASSUME_YES=1; shift ;;
      -h|--help)    usage; exit 0 ;;
      *)            die "unknown option: $1 (try --help)" ;;
    esac
  done

  # Environment overrides kept for compatibility with the older deployer.
  if [[ -n "${REPO_URL:-}" ]]; then
    REPO="$REPO_URL"
  fi
  if [[ -n "${DEPLOY_DOMAIN:-}" && -z "$DOMAIN" ]]; then
    DOMAIN="$DEPLOY_DOMAIN"
  fi
}

# ---------------------------------------------------------------------------
# preflight
# ---------------------------------------------------------------------------
require_root() {
  [[ ${EUID:-$(id -u)} -eq 0 ]] || die "run this as root (sudo bash $0)"
  [[ -f /etc/debian_version ]] || die "this installer targets Debian; /etc/debian_version is missing"
  command -v apt-get >/dev/null 2>&1 || die "apt-get not found"
}

detect_os() {
  # shellcheck disable=SC1091
  . /etc/os-release
  info "host: ${PRETTY_NAME:-unknown Debian}"
  if [[ "${VERSION_ID:-}" != "13" ]]; then
    warn "written for Debian 13; ${VERSION_ID:-unknown} may need adjustments"
  fi
}

resolve_answers() {
  if [[ -z "$DOMAIN" && $DO_NGINX -eq 1 ]]; then
    if [[ $ASSUME_YES -eq 0 && -t 0 ]]; then
      printf '\nDomain name for this app (blank = serve over plain HTTP): '
      read -r DOMAIN || true
    fi
  fi

  if [[ -n "$DOMAIN" ]]; then
    [[ "$DOMAIN" =~ ^([a-zA-Z0-9]([a-zA-Z0-9-]*[a-zA-Z0-9])?\.)+[a-zA-Z]{2,}$ ]] \
      || die "'$DOMAIN' does not look like a hostname"
    if [[ -z "$EMAIL" && $DO_TLS -eq 1 && $ASSUME_YES -eq 0 && -t 0 ]]; then
      printf "E-mail for Let's Encrypt notices: "
      read -r EMAIL || true
    fi
  else
    DO_TLS=0
    if [[ $DO_NGINX -eq 1 ]]; then
      warn "no domain given — nginx will serve HTTP only, no certificate"
    fi
  fi
}

# ---------------------------------------------------------------------------
# packages
# ---------------------------------------------------------------------------
install_packages() {
  log "Installing system packages"
  export DEBIAN_FRONTEND=noninteractive
  apt-get update -qq
  apt-get install -y --no-install-recommends \
    ca-certificates curl gnupg nginx openssl \
    build-essential python3
}

ensure_node() {
  local major=""
  if command -v node >/dev/null 2>&1 && command -v npm >/dev/null 2>&1; then
    major="$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0)"
    if [[ "$major" =~ ^[0-9]+$ ]] && (( major >= 20 )); then
      info "node $(node -v) and npm $(npm -v) already present — keeping them"
      return
    fi
    warn "node $(node -v 2>/dev/null || echo missing) is too old (need >= 20)"
  fi

  log "Installing Node.js ${NODE_MAJOR}.x from NodeSource"
  curl -fsSL "https://deb.nodesource.com/setup_${NODE_MAJOR}.x" -o /tmp/nodesource_setup.sh
  bash /tmp/nodesource_setup.sh
  rm -f /tmp/nodesource_setup.sh
  apt-get install -y nodejs

  major="$(node -p 'process.versions.node.split(".")[0]')"
  (( major >= 20 )) || die "installed Node.js $(node -v) is still below the required 20"
  info "node $(node -v), npm $(npm -v)"
}

# ---------------------------------------------------------------------------
# application source
# ---------------------------------------------------------------------------
copy_tree() {
  local from="$1" to="$2"
  mkdir -p "$to"
  tar -C "$from" \
      --exclude=node_modules \
      --exclude=.next \
      --exclude=data \
      --exclude=artifacts \
      --exclude=.git \
      -cf - . | tar -C "$to" -xf -
}

download_from_github() {
  command -v curl >/dev/null 2>&1 || die "curl is required to download the project"
  local url="https://api.github.com/repos/${REPO}/tarball/${BRANCH}"
  local auth=()
  if [[ -n "$TOKEN" ]]; then
    auth=(-H "Authorization: Bearer ${TOKEN}")
  fi

  log "Downloading ${REPO}@${BRANCH}"
  rm -rf "$STAGING_DIR"
  mkdir -p "$STAGING_DIR"

  if ! curl -fsSL -H "User-Agent: bimems-installer" "${auth[@]}" \
        "$url" -o /tmp/bimems-src.tar.gz; then
    die "download failed. For a private repo pass --token; or upload the folder and use --source PATH"
  fi

  tar -xzf /tmp/bimems-src.tar.gz -C "$STAGING_DIR" --strip-components=1
  rm -f /tmp/bimems-src.tar.gz
}

fetch_source() {
  local stage=""

  if [[ -n "$SOURCE" ]]; then
    [[ -d "$SOURCE" ]] || die "--source '$SOURCE' is not a directory"
    [[ -f "$SOURCE/package.json" ]] || die "--source '$SOURCE' has no package.json"
    stage="$(cd "$SOURCE" && pwd)"
  elif [[ $FORCE_DOWNLOAD -eq 0 && -f "$SCRIPT_DIR/package.json" ]]; then
    stage="$SCRIPT_DIR"
    info "using the project bundled with this script: $stage"
  else
    download_from_github
    stage="$STAGING_DIR"
  fi

  if [[ "$stage" == "$APP_DIR" ]]; then
    info "project already lives in ${APP_DIR}; building it there"
  else
    log "Deploying project to ${APP_DIR}"
    copy_tree "$stage" "$APP_DIR"
  fi

  [[ -f "$APP_DIR/package.json" ]] || die "${APP_DIR}/package.json is missing after copy"
  [[ -f "$APP_DIR/src/lib/db.ts" ]] || die "${APP_DIR} does not look like the BIMEMS project"
}

# ---------------------------------------------------------------------------
# accounts and directories
# ---------------------------------------------------------------------------
ensure_user() {
  if id "$APP_USER" >/dev/null 2>&1; then
    info "service account '${APP_USER}' already exists"
  else
    log "Creating service account '${APP_USER}'"
    useradd --system --home-dir "$APP_DIR" --no-create-home \
            --shell /usr/sbin/nologin "$APP_USER"
  fi

  mkdir -p "$DB_DIR"
  chown -R "${APP_USER}:${APP_USER}" "$DB_DIR"
  chmod 750 "$DB_DIR"
}

# ---------------------------------------------------------------------------
# build
# ---------------------------------------------------------------------------
install_deps() {
  log "Installing npm dependencies (compiles better-sqlite3 if no prebuilt binary is available)"
  cd "$APP_DIR"
  # The build needs typescript/tailwind/postcss, so dev dependencies are
  # installed regardless of NODE_ENV. npm's cache is pinned so an inherited
  # HOME cannot make it fail with a permission error.
  export npm_config_cache="${npm_config_cache:-/root/.npm}"
  mkdir -p "$npm_config_cache"
  if [[ -f package-lock.json ]]; then
    npm ci --include=dev --no-audit --no-fund
  else
    warn "package-lock.json missing — falling back to npm install"
    npm install --include=dev --no-audit --no-fund
  fi
}

build_app() {
  log "Building the application"
  cd "$APP_DIR"
  export NODE_ENV=production
  export BUILDCORE_DB_PATH="${DB_DIR}/buildcore.db"
  export HOME="${HOME:-/root}"

  npm run build

  # next start writes to .next/cache at runtime; the service user owns it.
  chown -R "${APP_USER}:${APP_USER}" "$APP_DIR"
  chown -R "${APP_USER}:${APP_USER}" "$DB_DIR"
}

# ---------------------------------------------------------------------------
# configuration files
# ---------------------------------------------------------------------------
write_env_file() {
  local existing_secret="" secret=""

  if [[ -f "$ENV_FILE" ]]; then
    existing_secret="$(grep -m1 '^SESSION_SECRET=' "$ENV_FILE" 2>/dev/null | cut -d= -f2- || true)"
  fi
  secret="${existing_secret:-$(openssl rand -hex 32)}"

  log "Writing ${ENV_FILE}"
  ( umask 077; cat > "$ENV_FILE" <<EOF
# Managed by install.sh — re-running the installer keeps SESSION_SECRET.
NODE_ENV=production
SESSION_SECRET=${secret}
BUILDCORE_DB_PATH=${DB_DIR}/buildcore.db
EOF
  )
  chmod 600 "$ENV_FILE"
  if [[ -n "$existing_secret" ]]; then
    info "session secret kept from the previous install"
  else
    info "session secret newly generated"
  fi
}

write_service() {
  local node_bin
  node_bin="$(command -v node)" || die "node is not on PATH"
  [[ -x "$node_bin" ]] || die "node at '${node_bin}' is not executable"

  log "Writing /etc/systemd/system/${SERVICE_NAME}.service"
  cat > "/etc/systemd/system/${SERVICE_NAME}.service" <<EOF
[Unit]
Description=BIMEMS — BuildCore materials and equipment management
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=${APP_USER}
Group=${APP_USER}
WorkingDirectory=${APP_DIR}
EnvironmentFile=${ENV_FILE}
ExecStart=${node_bin} ${APP_DIR}/node_modules/next/dist/bin/next start -H 127.0.0.1 -p ${APP_PORT}
Restart=on-failure
RestartSec=3
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=full
ProtectHome=true
ReadWritePaths=${DB_DIR}

[Install]
WantedBy=multi-user.target
EOF
  systemctl daemon-reload
}

write_nginx() {
  command -v nginx >/dev/null 2>&1 || { warn "nginx is not installed; skipping site config"; return; }

  local server_name="_;"
  if [[ -n "$DOMAIN" ]]; then
    server_name="${DOMAIN};"
  fi

  # Remove our site before rewriting it so a re-run cannot leave duplicates.
  rm -f "/etc/nginx/sites-enabled/${SERVICE_NAME}"

  log "Writing /etc/nginx/sites-available/${SERVICE_NAME}"
  cat > "/etc/nginx/sites-available/${SERVICE_NAME}" <<EOF
server {
    listen 80;
    listen [::]:80;
    server_name ${server_name}

    client_max_body_size 4m;

    location / {
        proxy_pass http://127.0.0.1:${APP_PORT};
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection "upgrade";
    }
}
EOF

  ln -sfn "/etc/nginx/sites-available/${SERVICE_NAME}" \
          "/etc/nginx/sites-enabled/${SERVICE_NAME}"
  nginx -t
  systemctl enable --now nginx >/dev/null 2>&1 || systemctl restart nginx
  systemctl reload nginx
}

open_firewall() {
  command -v ufw >/dev/null 2>&1 || return 0
  ufw status 2>/dev/null | grep -q '^Status: active' || return 0
  log "Allowing Nginx through ufw"
  ufw allow 'Nginx Full' >/dev/null
}

enable_tls() {
  [[ $DO_TLS -eq 1 && $DO_NGINX -eq 1 && -n "$DOMAIN" ]] || return 0

  if getent hosts "$DOMAIN" >/dev/null 2>&1; then
    info "DNS: ${DOMAIN} -> $(getent hosts "$DOMAIN" | awk '{print $1}' | head -n1)"
  else
    warn "${DOMAIN} does not resolve yet — certbot will likely fail"
  fi

  log "Requesting a Let's Encrypt certificate for ${DOMAIN}"
  export DEBIAN_FRONTEND=noninteractive
  apt-get install -y --no-install-recommends certbot python3-certbot-nginx

  local mailbox=(--register-unsafely-without-email)
  if [[ -n "$EMAIL" ]]; then
    mailbox=(--email "$EMAIL")
  fi

  certbot --nginx -d "$DOMAIN" --non-interactive --agree-tos --redirect "${mailbox[@]}"
}

# ---------------------------------------------------------------------------
# service
# ---------------------------------------------------------------------------
stop_service() {
  systemctl is-active --quiet "$SERVICE_NAME" 2>/dev/null || return 0
  log "Stopping ${SERVICE_NAME} for the update"
  systemctl stop "$SERVICE_NAME"
}

start_service() {
  log "Starting ${SERVICE_NAME}"
  systemctl enable "$SERVICE_NAME" >/dev/null 2>&1 || true
  systemctl restart "$SERVICE_NAME"

  if ! wait_for_port; then
    systemctl status "$SERVICE_NAME" --no-pager --lines 20 || true
    journalctl -u "$SERVICE_NAME" --no-pager --lines 30 || true
    die "${SERVICE_NAME} did not answer within 30s — see the log above"
  fi
}

wait_for_port() {
  local i
  for i in $(seq 1 30); do
    if curl -fsS -o /dev/null "http://127.0.0.1:${APP_PORT}/login"; then
      info "http://127.0.0.1:${APP_PORT}/login answered"
      return 0
    fi
    sleep 1
  done
  return 1
}

summary() {
  local url
  if [[ $DO_TLS -eq 1 && -n "$DOMAIN" ]]; then
    url="https://${DOMAIN}"
  elif [[ -n "$DOMAIN" ]]; then
    url="http://${DOMAIN}"
  else
    url="http://$(curl -fsS https://api.ipify.org 2>/dev/null || hostname -I | awk '{print $1}')"
  fi

  cat <<EOF

[install] Done.

  URL           ${url}
  Code          ${APP_DIR}
  Database      ${DB_DIR}/buildcore.db
  Environment   ${ENV_FILE}
  Service       systemctl status ${SERVICE_NAME}
  Logs          journalctl -u ${SERVICE_NAME} -f

  Sign in as admin / Admin@123 (change it from User Accounts).

  To update: upload a newer copy of this script and re-run it. The code is
  replaced and rebuilt; ${DB_DIR}/buildcore.db and SESSION_SECRET are kept.
EOF
}

# ---------------------------------------------------------------------------
main() {
  parse_args "$@"
  require_root
  detect_os
  resolve_answers

  stop_service
  install_packages
  ensure_node
  fetch_source
  ensure_user
  install_deps
  build_app
  write_env_file
  write_service
  if [[ $DO_NGINX -eq 1 ]]; then
    write_nginx
    open_firewall
  fi
  start_service
  enable_tls
  summary
}

main "$@"
