#!/bin/sh
set -eu

cd "$(dirname "$0")/.."

if ! command -v docker >/dev/null 2>&1 || ! docker compose version >/dev/null 2>&1; then
    printf '%s\n' 'Install Docker with the Compose plugin using SETUP.md, then rerun this script.' >&2
    exit 1
fi

if ! docker info >/dev/null 2>&1; then
    printf '%s\n' 'Start Docker Desktop or the Docker service and check that the current user can access it.' >&2
    exit 1
fi

if [ ! -e .env ]; then
    umask 077
    setup_env=$(mktemp .env.setup.XXXXXX)
    trap 'rm -f "$setup_env"' EXIT HUP INT TERM
    docker run --rm php:8.4-cli-bookworm php -r '
        echo "COMPOSE_PROJECT_NAME=rasi_crm_", bin2hex(random_bytes(4)), PHP_EOL;
        echo "CRM_APP_KEY=base64:", base64_encode(random_bytes(32)), PHP_EOL;
        echo "CRM_DB_PASSWORD=", bin2hex(random_bytes(24)), PHP_EOL;
        echo "CRM_DB_ROOT_PASSWORD=", bin2hex(random_bytes(24)), PHP_EOL;
        echo "CRM_API_PORT=8000", PHP_EOL;
        echo "CRM_WEB_PORT=5173", PHP_EOL;
    ' > "$setup_env"
    printf 'CRM_UID=%s\nCRM_GID=%s\n' "$(id -u)" "$(id -g)" >> "$setup_env"
    mv "$setup_env" .env
    trap - EXIT HUP INT TERM
fi

docker compose config --quiet
docker compose up --build --wait --wait-timeout 480
docker compose exec -T backend env APP_ENV=testing DB_CONNECTION=sqlite DB_DATABASE=:memory: DB_URL= php artisan test
docker compose exec -T frontend npm run build
docker compose ps
