#!/usr/bin/env bash
# Manual deployment of reviewed origin/main; never scheduled automatically.
set -euo pipefail
repo="$HOME/apps/Smart-AI-Helpdesk"
cd "$repo"
test "$(git branch --show-current)" = main
test "$(git remote get-url origin)" = https://github.com/MinhNguyen-code/Smart-AI-Helpdesk.git
if test -n "$(git status --porcelain)"; then
    printf '%s\n' 'STOP: checkout contains unpublished changes. Publish/review deployment fixes first; do not reset or stash them automatically.' >&2
    exit 1
fi
export PATH="$HOME/.nvm/versions/node/v24.23.0/bin:$PATH"
git fetch origin main
git merge --ff-only origin/main
pending=$(comm -23 \
    <(find server/migrations -maxdepth 1 -type f -name '*.js' -printf '%f\n' | sort) \
    <(sudo -n mysql --batch --skip-column-names -e 'SELECT name FROM smart_it_helpdesk_prod.knex_migrations' | sort))
if test -n "$pending"; then
    printf 'Pending production migrations:\n%s\n' "$pending"
    if test "${1:-}" != --apply-reviewed-migrations; then
        printf '%s\n' 'STOP: review migrations and compatibility first; rerun with --apply-reviewed-migrations only after approval.' >&2
        exit 1
    fi
fi
npm ci --no-audit --no-fund
NODE_ENV=test DB_TEST_USER=sih_new_test NODE_OPTIONS=--max-old-space-size=256 \
    node --test --test-concurrency=1 server/tests/unit/*.test.js server/tests/api/*.test.js
NODE_ENV=test NODE_OPTIONS=--max-old-space-size=256 npm run test:frontend -- --maxWorkers=1
NODE_OPTIONS=--max-old-space-size=384 VITE_API_BASE_URL=/api/v1 npm run build
npm prune --omit=dev --ignore-scripts --no-audit --no-fund
sudo -n systemctl start sihdesk-backup.service
# Existing public release continues serving throughout checkout/install/test/build.
if test -n "$pending"; then sudo -n systemctl stop sihdesk; fi
bash deploy/azure/prepare-release.sh
if test -n "$pending"; then
    # Fail closed if migration fails. Do not rollback schema or restart incompatible code.
    sudo -n systemctl start sihdesk-migrate.service
fi
sudo -n systemctl restart sihdesk
if ! curl --fail --silent --retry 15 --retry-connrefused --retry-delay 1 https://sihdesk.tech/api/v1/ready; then
    printf '\nReadiness failed. Inspect journal; database rollback is forbidden. Previous release paths are preserved in ~/sihdesk-previous-*.txt.\n' >&2
    exit 1
fi
printf '\n'
/usr/local/bin/sihdesk-node deploy/azure/smoke-production.mjs
printf 'Deployment verified at %s\n' "$(git rev-parse HEAD)"
