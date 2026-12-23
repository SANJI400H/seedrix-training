#!/bin/bash
# Runs ON the EC2 host (sent by GitHub Actions through AWS Systems Manager).
# Usage: deploy.sh <ecr-registry> <image-tag> <region>
set -euo pipefail

REGISTRY="$1"
TAG="$2"
REGION="$3"
APP=/opt/seedrix-learning
mkdir -p "$APP"
cd "$APP"

# Server-only secrets live in SSM Parameter Store as /seedrix/prod/LEARNING_<NAME>
# (SecureString). Set them with deploy/aws/set-secret.ps1.
fetch() {
  aws ssm get-parameter --region "$REGION" --with-decryption --name "/seedrix/prod/LEARNING_$1" \
    --query Parameter.Value --output text 2>/dev/null || true
}

{
  echo "ECR_REGISTRY=$REGISTRY"
  echo "IMAGE_TAG=$TAG"
  for key in SUPABASE_SERVICE_ROLE_KEY RESEND_API_KEY RESEND_FROM SEEDRIX_TEAM_EMAIL \
             INVOICE_ADMIN_SECRET PAYMENT_PROVIDER NGENIUS_API_KEY NGENIUS_OUTLET_ID \
             NGENIUS_WEBHOOK_SECRET NGENIUS_API_BASE \
             PAYMENT_CARD_ENABLED PAYMENT_TABBY_ENABLED PAYMENT_TAMARA_ENABLED LEAD_INGEST_SECRET \
             META_VERIFY_TOKEN META_APP_SECRET META_PAGE_ACCESS_TOKEN; do
    val="$(fetch "$key")"
    if [ -n "$val" ] && [ "$val" != "None" ]; then echo "$key=$val"; fi
  done
} > .env.new
mv .env.new .env
chmod 600 .env

docker network inspect edge >/dev/null 2>&1 || docker network create edge
aws ecr get-login-password --region "$REGION" | docker login --username AWS --password-stdin "$REGISTRY"
docker compose pull
docker compose up -d --remove-orphans
docker image prune -f

# Fail the deploy if the app doesn't come up
for i in $(seq 1 30); do
  if docker compose exec -T learning wget -qO- http://127.0.0.1:3000/en >/dev/null 2>&1; then echo "Deployed $TAG"; exit 0; fi
  sleep 3
done
echo "Seedrix Learning did not respond after deploy" >&2
docker compose logs --tail 80
exit 1
