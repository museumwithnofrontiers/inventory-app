#!/usr/bin/env bash
#
# provision-export.sh — the data-package export on the inventory server (M20, ADR 010)
#
# Sets up what scripts/exporters/run-export.sh needs, once per server:
#   - the read-only MySQL account `data_export` (SELECT on the inventory
#     database only, from this machine only);
#   - its credentials file for deploy, ~/.data-export.env, written here and
#     never printed;
#   - the folder the exports and the uploaded bundles go to, /opt/exports.
# The inventory application is not changed.
#
# Run as root, after scripts/provision.sh (the deploy user, MySQL) and
# scripts/search/provision-search.sh (Node):
#
#   sudo bash provision-export.sh
#
# Optional env vars (or scripts/infra.local):
#   DATA_EXPORT_DB   default inventory; the database the account reads
#
# Idempotent: a re-run keeps the password and changes only what differs.
#
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
[[ -f "${SCRIPT_DIR}/../infra.local" ]] && source "${SCRIPT_DIR}/../infra.local"

DEPLOY_USER="deploy"
DB_USER="data_export"
DB_NAME="${DATA_EXPORT_DB:-inventory}"
ENV_FILE="/home/${DEPLOY_USER}/.data-export.env"
EXPORTS_DIR="/opt/exports"

info()  { echo -e "\033[0;32m[EXPORT]\033[0m $1"; }
error() { echo -e "\033[0;31m[EXPORT]\033[0m $1"; exit 1; }

[[ $EUID -ne 0 ]] && error "Run as root (or via sudo)."
id "${DEPLOY_USER}" >/dev/null 2>&1 || error "The ${DEPLOY_USER} user is missing: run scripts/provision.sh first."
command -v mysql >/dev/null 2>&1 || error "mysql is missing: run scripts/provision.sh first."
command -v node >/dev/null 2>&1 || error "node is missing: run scripts/search/provision-search.sh first (it installs Node)."
NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
(( NODE_MAJOR >= 22 )) || error "Node ${NODE_MAJOR} is too old for the exporters (needs 22 or later)."

# =============================================================================
# 1. The folders: the exports, and the bundles the workflow uploads
# =============================================================================
install -d -m 0755 -o "${DEPLOY_USER}" -g "${DEPLOY_USER}" "${EXPORTS_DIR}" "${EXPORTS_DIR}/releases"

# =============================================================================
# 2. The read-only account and its credentials file
# =============================================================================
if [[ ! -f "${ENV_FILE}" ]]; then
    info "Writing the export's database credentials to ${ENV_FILE}..."
    DB_PASSWORD="$(openssl rand -base64 32 | tr -d '/+=|' | head -c 32)"
    ( umask 077; cat > "${ENV_FILE}" <<ENV
DB_HOST=127.0.0.1
DB_PORT=3306
DB_DATABASE=${DB_NAME}
DB_USERNAME=${DB_USER}
DB_PASSWORD=${DB_PASSWORD}
ENV
    )
fi
chown "${DEPLOY_USER}:${DEPLOY_USER}" "${ENV_FILE}"
chmod 600 "${ENV_FILE}"
DB_PASSWORD="$(grep '^DB_PASSWORD=' "${ENV_FILE}" | cut -d= -f2-)"
[[ "${DB_PASSWORD}" =~ ^[A-Za-z0-9]+$ ]] || error "${ENV_FILE} holds no usable DB_PASSWORD."

# SELECT on the inventory database and nothing else, from this machine only.
mysql -u root <<SQL
CREATE USER IF NOT EXISTS '${DB_USER}'@'localhost' IDENTIFIED BY '${DB_PASSWORD}';
ALTER USER '${DB_USER}'@'localhost' IDENTIFIED BY '${DB_PASSWORD}';
REVOKE ALL PRIVILEGES, GRANT OPTION FROM '${DB_USER}'@'localhost';
GRANT SELECT ON \`${DB_NAME}\`.* TO '${DB_USER}'@'localhost';
SQL
info "MySQL user ${DB_USER}: SELECT on ${DB_NAME} only."

info "Done. Next: run export-data-packages-ovh.yml (Run workflow) in inventory-app."
