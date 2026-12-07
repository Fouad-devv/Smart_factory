#!/bin/sh
# Opt-in setup for a local demo. Existing stock and credentials are preserved.
set -eu
cd "$(dirname "$0")/../.."
docker compose up -d --wait postgres
docker compose run --rm --no-deps -T odoo sh -ec '
    exec /entrypoint.sh odoo -d "$ODOO_DB_NAME" -i cold_chain -u cold_chain --without-demo=all --stop-after-init --no-http'
docker compose run --rm --no-deps -T odoo sh -ec '
    exec /entrypoint.sh odoo shell -d "$ODOO_DB_NAME" --no-http' < scripts/t03/seed_odoo.py

