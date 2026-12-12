#!/usr/bin/env bash
# Üretim .env dosyasını oluşturur: parolaları rastgele üretir, dış anahtarları sorar (ekrana yazmaz).
# Kullanım: bash scripts/env-uret.sh https://alanadi.com
set -euo pipefail
cd "$(dirname "$0")/.."
site="${1:?Kullanım: bash scripts/env-uret.sh https://alanadi.com}"
site="${site%/}"
[[ "$site" == https://* ]] || { echo "Adres https:// ile başlamalı"; exit 1; }
[[ ! -e .env ]] || { echo ".env zaten var, dokunulmadı."; exit 1; }

gizli() { openssl rand -hex 32; }
read -rsp "Resend API anahtarı (re_...): " resend; echo
read -rp "Google Client ID: " gid
read -rsp "Google Client Secret: " gsecret; echo
[[ "$resend" =~ ^re_[A-Za-z0-9_]+$ ]] || { echo "Resend anahtarı re_ ile başlamalı. .env yazılmadı."; exit 1; }
[[ "$gid" =~ ^[A-Za-z0-9-]+\.apps\.googleusercontent\.com$ ]] || { echo "Google Client ID .apps.googleusercontent.com ile bitmeli. .env yazılmadı."; exit 1; }
[[ "$gsecret" =~ ^[A-Za-z0-9_-]+$ ]] || { echo "Google Client Secret hatalı. .env yazılmadı."; exit 1; }

umask 077
cat > .env <<ENV
NEXT_PUBLIC_SITE_URL=$site
TRUST_PROXY_HEADER=x-real-ip
APP_PORT=3100

POSTGRES_USER=campinly
POSTGRES_PASSWORD=$(gizli)
POSTGRES_DB=campinly
DB_PORT=5455

AUTH_SECRET=$(gizli)
AUTH_TRUST_HOST=true
GOOGLE_CLIENT_ID=$gid
GOOGLE_CLIENT_SECRET=$gsecret

APP_SMTP_URL=smtps://resend:$resend@smtp.resend.com:465
MAIL_FROM="Campinly <no-reply@${site#https://}>"

S3_ACCESS_KEY=$(gizli)
S3_SECRET_KEY=$(gizli)
S3_PUBLIC_URL=$site/campinly
ENV
echo ".env hazır."
