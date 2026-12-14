#!/usr/bin/env bash
# ---------------------------------------------------------------------------
# CoreSync — one-shot installer for Debian 13 (trixie)
#
# Installs Node.js, nginx, a systemd service and a Let's Encrypt certificate
# for the CoreSync Next.js application.
#
# Safe to re-run: updates download the branch again and replace the code,
# while the SQLite database and the session secret are preserved.
#
#   sudo bash install.sh --domain app.example.com --email you@example.com
#   sudo bash install.sh                       # later: update only
#
# Run `bash install.sh --help` for every option.
# ---------------------------------------------------------------------------
set -Eeuo pipefail

trap 'rc=$?; printf "\n[install] FAILED (exit %s) at line %s\n" "$rc" "$LINENO" >&2; exit "$rc"' ERR

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

APP_USER="coresync"
SERVICE_NAME="coresync"
APP_DIR="/opt/coresync"
STAGING_DIR="/opt/coresync-src"
BACKUP_DIR="/opt/coresync-previous"
ENV_FILE="/etc/coresync.env"
APP_PORT="3000"
NODE_MAJOR="24"

DEFAULT_REPO="hahacrunchyrollls/System"
DEFAULT_BRANCH="main"
REPO="$DEFAULT_REPO"
BRANCH="$DEFAULT_BRANCH"
SUPABASE_DB_URL="${SUPABASE_DB_URL:-}"
ADMIN_USERNAME="${ADMIN_USERNAME:-admin}"
ADMIN_PASSWORD="${ADMIN_PASSWORD:-}"
ADMIN_NAME="${ADMIN_NAME:-System Administrator}"
TOKEN="${GITHUB_TOKEN:-}"
SOURCE=""
FORCE_DOWNLOAD=0
IS_EXISTING=0
STATE_LOADED=0
STATE_FILE="/etc/coresync-install.conf"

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

Source selection:

  First run   Downloads the branch from GitHub, unless this folder already
              contains the project (then the folder is used as-is).
  Re-run      Always downloads the branch again and replaces the app folder,
              keeping the database and SESSION_SECRET. This is how you update;
              no options are needed because settings are remembered. An update
              never prompts: the domain and certificate of the working install
              are reused, and recovered from nginx/certbot if the saved
              settings file is ever missing.

  --source PATH         Install from a local copy of the project
  --repo OWNER/NAME     GitHub repository (default: hahacrunchyrollls/System)
  --branch NAME         Git branch or tag (default: main)
  --token TOKEN         GitHub token, for a private repository
  --from-repo           Always download from GitHub, even on the first run

Where things go:

  --user NAME           Service account (default: coresync)
  --app-dir PATH        Application directory (default: /opt/coresync)
  --port PORT           Internal port for next start (default: 3000)
  --supabase-db-url URL Postgres connection string from Supabase; asked for
                        on a fresh install and reused on every update
  --admin-user NAME     Administrator username (default: admin)
  --admin-password PW   Administrator password (generated when omitted)
  --admin-name NAME     Administrator display name

Web server:

  --domain DOMAIN       Domain name for nginx + Let's Encrypt
  --email ADDRESS       Address for Let's Encrypt expiry notices
  --tls                 Re-enable the certificate if it was turned off
  --no-tls              Configure nginx only, no certificate
  --no-nginx            Skip nginx entirely (bring your own reverse proxy)
                        (only a fresh install prompts for a domain)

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
      --supabase-db-url) SUPABASE_DB_URL="${2:?--supabase-db-url needs a value}"; shift 2 ;;
      --admin-user)     ADMIN_USERNAME="${2:?--admin-user needs a value}"; shift 2 ;;
      --admin-password) ADMIN_PASSWORD="${2:?--admin-password needs a value}"; shift 2 ;;
      --admin-name)     ADMIN_NAME="${2:?--admin-name needs a value}"; shift 2 ;;
      --port)       APP_PORT="${2:?--port needs a number}"; shift 2 ;;
      --domain)     DOMAIN="${2:?--domain needs a hostname}"; shift 2 ;;
      --email)      EMAIL="${2:?--email needs an address}"; shift 2 ;;
      --node-major) NODE_MAJOR="${2:?--node-major needs a number}"; shift 2 ;;
      --tls)        DO_TLS=1; shift ;;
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

# True when a previous run left an application tree in place.
is_existing_install() {
  [[ -f "${APP_DIR}/package.json" && -f "${APP_DIR}/src/lib/db.ts" ]]
}

load_state() {
  [[ -f "$STATE_FILE" ]] || return 0
  # shellcheck disable=SC1090
  . "$STATE_FILE"
  if [[ -n "${STATE_DOMAIN:-}" ]]; then
    DOMAIN="$STATE_DOMAIN"
  fi
  if [[ -n "${STATE_EMAIL:-}" ]]; then
    EMAIL="$STATE_EMAIL"
  fi
  if [[ -n "${STATE_PORT:-}" ]]; then
    APP_PORT="$STATE_PORT"
  fi
  if [[ -n "${STATE_BRANCH:-}" ]]; then
    BRANCH="$STATE_BRANCH"
  fi
  if [[ -n "${STATE_APP_DIR:-}" ]]; then
    APP_DIR="$STATE_APP_DIR"
  fi
  if [[ -n "${STATE_DB_URL:-}" && -z "$SUPABASE_DB_URL" ]]; then
    SUPABASE_DB_URL="$STATE_DB_URL"
  fi
  if [[ -n "${STATE_USER:-}" ]]; then
    APP_USER="$STATE_USER"
  fi
  if [[ -n "${STATE_TLS:-}" ]]; then
    DO_TLS="$STATE_TLS"
  fi
  if [[ -n "${STATE_NGINX:-}" ]]; then
    DO_NGINX="$STATE_NGINX"
  fi
  STATE_LOADED=1
  info "reusing settings from ${STATE_FILE}"
}

# On an update the saved file is normally enough. If it is missing but the
# site is already deployed, rebuild the answers from what is on the server so
# a re-run neither asks again nor drops the domain and certificate it already
# has. Without this a lost state file would leave the installer with no domain
# and disable TLS on a working site.
recover_settings_from_server() {
  [[ $IS_EXISTING -eq 1 && $STATE_LOADED -eq 0 ]] || return 0

  local site="/etc/nginx/sites-available/${SERVICE_NAME}"
  local found=""
  if [[ -f "$site" ]]; then
    found="$(awk '$1 == "server_name" { gsub(/;/, "", $2); if ($2 != "_" && $2 != "") { print $2; exit } }' "$site")"
  fi
  if [[ -z "$found" ]]; then
    found="$(certbot certificates 2>/dev/null | sed -n 's/.*Domains: *//p' | awk '{print $1}' | head -n1)"
  fi
  [[ -n "$found" ]] || return 0

  DOMAIN="$found"
  info "recovered the domain from the existing install: ${DOMAIN}"
  if [[ -z "$SUPABASE_DB_URL" && -f "$ENV_FILE" ]]; then
    SUPABASE_DB_URL="$(grep -m1 '^SUPABASE_DB_URL=' "$ENV_FILE" 2>/dev/null | cut -d= -f2- || true)"
    if [[ -n "$SUPABASE_DB_URL" ]]; then
      info "recovered the database connection from ${ENV_FILE}"
    fi
  fi
  if [[ -d "/etc/letsencrypt/live/${DOMAIN}" ]]; then
    DO_TLS=1
    info "an existing certificate was found, TLS stays on"
  fi
}

save_state() {
  log "Saving settings to ${STATE_FILE}"
  ( umask 077; cat > "$STATE_FILE" <<EOF
# Written by install.sh — read on every re-run so updates need no options.
STATE_DOMAIN='${DOMAIN}'
STATE_EMAIL='${EMAIL}'
STATE_PORT='${APP_PORT}'
STATE_BRANCH='${BRANCH}'
STATE_APP_DIR='${APP_DIR}'
STATE_DB_URL='${SUPABASE_DB_URL}'
STATE_USER='${APP_USER}'
STATE_TLS='${DO_TLS}'
STATE_NGINX='${DO_NGINX}'
EOF
  )
  chmod 600 "$STATE_FILE"
}

resolve_answers() {
  # The connection string is needed on every run, but a fresh install is the
  # only time it must be typed in; updates find it in the env file or state.
  if [[ -z "$SUPABASE_DB_URL" && $ASSUME_YES -eq 0 && -t 0 ]]; then
    printf '\nSupabase connection string (Project Settings -> Database -> Connection string): '
    read -r SUPABASE_DB_URL || true
  fi

  # An update reuses the saved answers, so it never interrupts to ask again.
  # Only a fresh install, or an explicit --domain, reaches these prompts.
  if [[ -z "$DOMAIN" && $DO_NGINX -eq 1 && $IS_EXISTING -eq 0 ]]; then
    if [[ $ASSUME_YES -eq 0 && -t 0 ]]; then
      printf '\nDomain name for this app (blank = serve over plain HTTP): '
      read -r DOMAIN || true
    fi
  fi

  if [[ -n "$DOMAIN" ]]; then
    [[ "$DOMAIN" =~ ^([a-zA-Z0-9]([a-zA-Z0-9-]*[a-zA-Z0-9])?\.)+[a-zA-Z]{2,}$ ]] \
      || die "'$DOMAIN' does not look like a hostname"
    if [[ -z "$EMAIL" && $IS_EXISTING -eq 0 && $DO_TLS -eq 1 && $ASSUME_YES -eq 0 && -t 0 ]]; then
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

# Replace the application tree with a fresh copy of the source.
# Only code is swapped: node_modules/.next/data/.git are never copied, and the
# live database lives outside APP_DIR, so nothing user-generated is touched.
replace_app_tree() {
  local stage="$1"
  if [[ "$stage" == "$APP_DIR" ]]; then
    info "project already lives in ${APP_DIR}; rebuilding it there"
    return 0
  fi

  log "Replacing the application in ${APP_DIR}"
  mkdir -p "$APP_DIR"
  # Clear the previous code so files deleted upstream really disappear.
  # node_modules/.next/data are kept here: data never belongs inside APP_DIR
  # anyway, and npm ci rebuilds node_modules to match the new lock file.
  find "$APP_DIR" -mindepth 1 -maxdepth 1 \
       ! -name node_modules ! -name .next ! -name data \
       -exec rm -rf {} +
  copy_tree "$stage" "$APP_DIR"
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

  if ! curl -fsSL -H "User-Agent: coresync-installer" "${auth[@]}" \
        "$url" -o /tmp/coresync-src.tar.gz; then
    die "download failed. For a private repo pass --token; or upload the folder and use --source PATH"
  fi

  tar -xzf /tmp/coresync-src.tar.gz -C "$STAGING_DIR" --strip-components=1
  rm -f /tmp/coresync-src.tar.gz
}

# Local copy used when the source is a folder rather than GitHub.
fetch_local_source() {
  local stage=""
  if [[ -n "$SOURCE" ]]; then
    [[ -d "$SOURCE" ]] || die "--source '$SOURCE' is not a directory"
    [[ -f "$SOURCE/package.json" ]] || die "--source '$SOURCE' has no package.json"
    stage="$(cd "$SOURCE" && pwd)"
    info "using the local copy: ${stage}"
  elif [[ -f "$SCRIPT_DIR/package.json" ]]; then
    stage="$SCRIPT_DIR"
    info "using the project bundled with this script: ${stage}"
  else
    die "no local project found; run without an existing install or pass --source PATH"
  fi

  replace_app_tree "$stage"
  [[ -f "$APP_DIR/package.json" ]] || die "${APP_DIR}/package.json is missing after copy"
  [[ -f "$APP_DIR/src/lib/db.ts" ]] || die "${APP_DIR} does not look like the CoreSync project"
}

# Keep the previous code (without node_modules/.next/data) so a failed update
# can be rolled back instead of leaving the server on a broken build.
backup_app_tree() {
  [[ $IS_EXISTING -eq 1 ]] || return 0
  log "Saving the current code to ${BACKUP_DIR} in case the update fails"
  rm -rf "$BACKUP_DIR"
  mkdir -p "$BACKUP_DIR"
  tar -C "$APP_DIR" \
      --exclude=node_modules --exclude=.next --exclude=data --exclude=.git \
      -cf - . | tar -C "$BACKUP_DIR" -xf -
}

restore_app_tree() {
  [[ -d "$BACKUP_DIR" && -f "$BACKUP_DIR/package.json" ]] || return 1
  warn "restoring the previous code from ${BACKUP_DIR}"
  find "$APP_DIR" -mindepth 1 -maxdepth 1 \
       ! -name node_modules ! -name .next ! -name data \
       -exec rm -rf {} +
  tar -C "$BACKUP_DIR" -cf - . | tar -C "$APP_DIR" -xf -
  return 0
}

# Called when the new code fails to build: put the old code back, rebuild it
# and start the service again so the site keeps running on the last good version.
rollback() {
  if ! restore_app_tree; then
    warn "no backup to restore; the service stays stopped"
    return 1
  fi

  log "Rebuilding the previous version"
  if install_deps && build_app; then
    start_service && info "the previous version is running again"
    return 0
  fi

  warn "the previous version also failed to build; the service stays stopped"
  return 1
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

  # The database lives in Supabase, so there is no local data directory to
  # create; the connection string is enough.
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
    npm ci --include=dev --no-audit --no-fund || return 1
  else
    warn "package-lock.json missing — falling back to npm install"
    npm install --include=dev --no-audit --no-fund || return 1
  fi
}

build_app() {
  log "Building the application"
  cd "$APP_DIR"
  export NODE_ENV=production
  export HOME="${HOME:-/root}"
  # `next build` evaluates pages, and a page can reach the database while it
  # is being collected. Without these exports the build fails on a fresh
  # server with "SUPABASE_DB_URL is not set" — and, before the fix below, that
  # failure was silent.
  export SUPABASE_DB_URL
  export SESSION_SECRET="${ENV_SESSION_SECRET:-${SUPABASE_DB_URL:+build}}"

  npm run build || return 1

  # next start writes to .next/cache at runtime; the service user owns it.
  chown -R "${APP_USER}:${APP_USER}" "$APP_DIR" || return 1
}

# ---------------------------------------------------------------------------
# configuration files
# ---------------------------------------------------------------------------
write_env_file() {
  local existing_secret="" secret="" existing_db=""

  local existing_admin_user="" existing_admin_pass="" existing_admin_name=""
  if [[ -f "$ENV_FILE" ]]; then
    existing_secret="$(grep -m1 '^SESSION_SECRET=' "$ENV_FILE" 2>/dev/null | cut -d= -f2- || true)"
    existing_db="$(grep -m1 '^SUPABASE_DB_URL=' "$ENV_FILE" 2>/dev/null | cut -d= -f2- || true)"
    existing_admin_user="$(grep -m1 '^ADMIN_USERNAME=' "$ENV_FILE" 2>/dev/null | cut -d= -f2- || true)"
    existing_admin_pass="$(grep -m1 '^ADMIN_PASSWORD=' "$ENV_FILE" 2>/dev/null | cut -d= -f2- || true)"
    existing_admin_name="$(grep -m1 '^ADMIN_NAME=' "$ENV_FILE" 2>/dev/null | cut -d= -f2- || true)"
  fi

  # The administrator exists only in the environment; keep a previous value so a
  # re-run never locks the operator out.
  ADMIN_USERNAME="${ADMIN_USERNAME:-${existing_admin_user:-admin}}"
  ADMIN_NAME="${ADMIN_NAME:-${existing_admin_name:-System Administrator}}"
  if [[ -z "$ADMIN_PASSWORD" ]]; then
    ADMIN_PASSWORD="${existing_admin_pass:-$(openssl rand -hex 12)}"
    ADMIN_PASSWORD_GENERATED=1
  fi
  secret="${existing_secret:-$(openssl rand -hex 32)}"
  ENV_SESSION_SECRET="$secret"

  # The connection string is captured from the flag, the environment, or the
  # previous env file, in that order. A fresh install must end up with one.
  SUPABASE_DB_URL="${SUPABASE_DB_URL:-${existing_db}}"
  [[ -n "$SUPABASE_DB_URL" ]]     || die "no Supabase database URL. Pass --supabase-db-url \"postgresql://...\" (Project Settings -> Database -> Connection string)."

  log "Writing ${ENV_FILE}"
  ( umask 077; cat > "$ENV_FILE" <<EOF
# Managed by install.sh — re-running the installer keeps SESSION_SECRET
# and the Supabase connection string.
NODE_ENV=production
SESSION_SECRET=${secret}
SUPABASE_DB_URL=${SUPABASE_DB_URL}
ADMIN_USERNAME=${ADMIN_USERNAME}
ADMIN_PASSWORD=${ADMIN_PASSWORD}
ADMIN_NAME=${ADMIN_NAME}
EOF
  )
  chmod 600 "$ENV_FILE"
  if [[ -n "$existing_secret" ]]; then
    info "session secret kept from the previous install"
  else
    info "session secret newly generated"
  fi
}

# Installs made before the CoreSync rename left a bimems.service pointing at
# /opt/bimems. It keeps restarting next to the new unit, so retire it.
retire_legacy_service() {
  local legacy="bimems"
  [[ "$SERVICE_NAME" != "$legacy" ]] || return 0
  local unit="/etc/systemd/system/${legacy}.service"
  local site_available="/etc/nginx/sites-available/${legacy}"
  local site_enabled="/etc/nginx/sites-enabled/${legacy}"
  local retired=0

  if [[ -f "$unit" ]]; then
    log "Retiring the old ${legacy}.service unit"
    systemctl disable --now "${legacy}.service" >/dev/null 2>&1 || true
    rm -f "$unit"
    retired=1
  fi

  # An old nginx site claims the same server_name; left enabled it can answer
  # for the domain and proxy to the retired port.
  if [[ -e "$site_enabled" || -f "$site_available" ]]; then
    log "Removing the old nginx site ${legacy}"
    rm -f "$site_enabled" "$site_available"
    retired=1
  fi

  if [[ $retired -eq 1 ]]; then
    systemctl daemon-reload
    nginx -t >/dev/null 2>&1 && systemctl reload nginx >/dev/null 2>&1 || true
    info "the previous application directory is left in place for reference"
  fi
}

write_service() {
  retire_legacy_service

  local node_bin
  node_bin="$(command -v node)" || die "node is not on PATH"
  [[ -x "$node_bin" ]] || die "node at '${node_bin}' is not executable"

  log "Writing /etc/systemd/system/${SERVICE_NAME}.service"
  cat > "/etc/systemd/system/${SERVICE_NAME}.service" <<EOF
[Unit]
Description=CoreSync — furniture manufacturing and retail operations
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
  Database      Supabase (SUPABASE_DB_URL in ${ENV_FILE})
  Environment   ${ENV_FILE}
  Service       systemctl status ${SERVICE_NAME}
  Logs          journalctl -u ${SERVICE_NAME} -f

  Sign in as ${ADMIN_USERNAME} (password in ${ENV_FILE}).
  Public sign-up is disabled; create other accounts from User Accounts.

  To update: just re-run this script. It downloads ${REPO}@${BRANCH} again,
  replaces the code in ${APP_DIR} and rebuilds. The Supabase database and
  SESSION_SECRET are kept.
EOF
}

# ---------------------------------------------------------------------------
build_and_install() {
  # Each step is checked explicitly. `set -e` is ignored for a function called
  # from an `if` condition (and in subshells too), so a bare `npm run build`
  # could fail and still let the service start against a half-written .next.
  write_env_file   || return 1
  install_deps     || return 1
  build_app        || return 1
  write_service    || return 1
  if [[ $DO_NGINX -eq 1 ]]; then
    write_nginx    || return 1
    open_firewall  || return 1
  fi
  save_state       || return 1
}

main() {
  # Settings from the previous run are applied first, so any option given on
  # the command line still wins (e.g. --port 4000 overrides the saved port).
  load_state
  parse_args "$@"
  require_root
  detect_os

  if is_existing_install; then
    IS_EXISTING=1
  fi

  # Fill in whatever the state file did not cover from the live deployment, so
  # an update keeps its domain and certificate instead of asking or disabling
  # TLS. Runs before the prompts, which skip entirely on an update.
  recover_settings_from_server

  resolve_answers

  if [[ $IS_EXISTING -eq 1 ]]; then
    log "Updating the existing installation in ${APP_DIR}"
    info "the Supabase database and SESSION_SECRET are kept"
    # An update never silently switches source: without --source the branch
    # is downloaded again, so re-running really installs the latest code.
    if [[ -n "$SOURCE" ]]; then
      info "using --source ${SOURCE} instead of GitHub"
    fi
  fi

  # Download first, with the old service still running, so a network failure
  # aborts the update before the site goes down.
  install_packages
  ensure_node

  local download_first=0
  if [[ -z "$SOURCE" && ( $IS_EXISTING -eq 1 || $FORCE_DOWNLOAD -eq 1 || ! -f "$SCRIPT_DIR/package.json" ) ]]; then
    download_first=1
    download_from_github
  fi

  backup_app_tree
  stop_service

  if [[ $download_first -eq 1 ]]; then
    replace_app_tree "$STAGING_DIR"
  else
    fetch_local_source
  fi
  ensure_user

  if ! build_and_install; then
    warn "the update failed to build"
    rollback || true
    die "update aborted. The database and SESSION_SECRET were not touched."
  fi

  start_service
  enable_tls
  summary
}

main "$@"
