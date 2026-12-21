#!/bin/bash
set -euo pipefail
export HOME=/root
cd /opt/app
git fetch origin main
git reset --hard origin/main

source /opt/veloce.env
cat > deploy/monitoring/targets.json <<JSON
[{"targets": ["http://web/health", "https://${DOMAIN}/health"]}]
JSON

compose="docker compose --env-file /opt/veloce.env -f deploy/docker-compose.yml"
$compose up -d --build --remove-orphans
$compose up -d --force-recreate caddy prometheus
sleep 5
$compose exec -T web wget -qO- http://127.0.0.1/health
$compose ps
