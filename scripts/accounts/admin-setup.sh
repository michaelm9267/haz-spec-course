#!/usr/bin/env bash
# Sets up the Admin page and Help email for the account service, then deploys it.
#
#   scripts/accounts/admin-setup.sh
#
# Asks for (all stored as Worker secrets, so none of them are in this repository or on the site):
#   ADMIN_USERNAMES  your HazRef username(s), comma-separated: who can open the Admin page
#   RESEND_API_KEY   a Resend API key, so Help questions are emailed to you (optional)
#   HELP_EMAIL_TO    the address Help questions go to: the one your Resend account uses
#
# Resend (free): sign up at https://resend.com with the address that should get the questions, then
# API Keys → Create API key (Sending access). Without a domain of your own, Resend only delivers to
# your own address, which is all this needs. Without email, questions still arrive on the Admin page.
#
# Needs Wrangler signed in to Cloudflare (cd accounts-worker && npx wrangler login).
set -euo pipefail
cd "$(dirname "$0")/../../accounts-worker"
[ -d node_modules ] || npm install

secret() { # name, prompt
  local value
  read -rp "$2: " value
  [ -n "$value" ] || return 1
  printf '%s' "$value" | npx wrangler secret put "$1"
}

echo "Admin: the HazRef username(s) that can open the Admin page (create the account on the site first)."
secret ADMIN_USERNAMES "Admin username(s)" || echo "Skipped: no admin set."

echo
read -rp "Email Help questions to you with Resend? [y/N] " yes
if [[ "$yes" =~ ^[Yy] ]]; then
  echo "Sign up at https://resend.com with the address that should receive questions, then create an API key (Sending access)."
  read -rsp "Resend API key (hidden): " key
  echo
  if [ -n "$key" ]; then
    printf '%s' "$key" | npx wrangler secret put RESEND_API_KEY
    secret HELP_EMAIL_TO "Address to send questions to (your Resend sign-up address)" || echo "Skipped: no address."
  fi
fi

echo
echo "Deploying the account service …"
npx wrangler deploy
echo
echo "Done. Sign in on HazRef with your admin username: the account menu now has Admin."
