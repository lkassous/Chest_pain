#!/usr/bin/env bash
set -euo pipefail

read -r -p "Adresse email de l'administrateur : " ADMIN_EMAIL
read -r -p "Prénom : " ADMIN_FIRST_NAME
read -r -p "Nom : " ADMIN_LAST_NAME
read -r -s -p "Mot de passe admin (14 caractères minimum) : " ADMIN_PASSWORD
printf '\n'
read -r -s -p "Confirmer le mot de passe : " ADMIN_PASSWORD_CONFIRM
printf '\n'

if [[ "$ADMIN_PASSWORD" != "$ADMIN_PASSWORD_CONFIRM" ]]; then
  printf 'Les mots de passe ne correspondent pas.\n' >&2
  exit 1
fi

export ADMIN_EMAIL ADMIN_FIRST_NAME ADMIN_LAST_NAME ADMIN_PASSWORD
unset ADMIN_PASSWORD_CONFIRM
trap 'unset ADMIN_EMAIL ADMIN_FIRST_NAME ADMIN_LAST_NAME ADMIN_PASSWORD' EXIT

docker compose --env-file deploy/.env -f deploy/compose.yaml run --rm --no-deps \
  -e ADMIN_EMAIL -e ADMIN_FIRST_NAME -e ADMIN_LAST_NAME -e ADMIN_PASSWORD \
  backend npm run admin:bootstrap
