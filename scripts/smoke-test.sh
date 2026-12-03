#!/usr/bin/env bash
# End-to-end smoke test against a running Chirp stack.
#
#   docker compose up -d --build
#   ./scripts/smoke-test.sh
#
# Covers: health, SPA serving, signup (+ OTP read from Mailpit), cookie
# sessions, CSRF protection, login, user search, starting a chat,
# sending/reading/paging messages, image upload + ownership checks, logout and
# account deletion (including the user's uploaded images).
# Needs: bash, curl, python3.
#
# Env overrides:
#   BASE_URL     app/API origin         (default http://localhost:5000)
#   MAILPIT_URL  Mailpit web/API origin (default http://localhost:8025)
set -euo pipefail

BASE_URL=${BASE_URL:-http://localhost:5000}
MAILPIT_URL=${MAILPIT_URL:-http://localhost:8025}
ROOT=$(cd "$(dirname "$0")/.." && pwd)
IMAGE="$ROOT/client/src/assets/logo_icon.png"
PASSWORD="smoke-test-123"
RUN_ID="$(date +%s)$RANDOM"
JARS=$(mktemp -d)
trap 'rm -rf "$JARS"' EXIT

pass() { printf '  \033[32m✔\033[0m %s\n' "$1"; }
fail() { printf '  \033[31m✘\033[0m %s\n' "$1" >&2; exit 1; }
# json '<python expression on d>'  — read JSON from stdin
json() { python3 -c 'import sys, json; d = json.load(sys.stdin); print(eval(sys.argv[1]))' "$1"; }

# Requests as a given user: each user has a cookie jar (the session cookie).
#   as <user> <curl args...>
as() {
  local jar="$JARS/$1"; shift
  curl -fsS -b "$jar" -c "$jar" -H 'X-Requested-With: smoke-test' "$@"
}
# as_json <user> <METHOD> <path> <json body>
as_json() { as "$1" -X "$2" "$BASE_URL$3" -H 'content-type: application/json' -d "$4"; }
# HTTP status only, never fails
status() { curl -s -o /dev/null -w '%{http_code}' "$@"; }

echo "Smoke testing $BASE_URL"

# Wait up to 60s for the server to come up.
for _ in $(seq 1 30); do
  curl -fsS "$BASE_URL/api/health" >/dev/null 2>&1 && break
  sleep 2
done
curl -fsS "$BASE_URL/api/health" | grep -q '"ok":true' || fail "health check"
pass "health check"

if curl -fs "$BASE_URL/" 2>/dev/null | grep -q '<div id="root">'; then
  pass "client is served"
else
  echo "  - client not served from this origin (API-only deploy?) — skipping"
fi

# Sign up a user (their cookie jar then holds the session). Handles both
# DISABLE_OTP modes.
signup() {
  local user=$1 email=$1@example.com res
  res=$(as_json "$user" POST /api/auth/signup "{\"username\":\"$user\",\"email\":\"$email\",\"password\":\"$PASSWORD\"}")
  echo "$res" | grep -q '"user"' && return # OTP disabled: already signed in

  # OTP mode: fetch the code from Mailpit (the subject ends with the code).
  local id="" otp
  for _ in $(seq 1 10); do
    id=$(curl -fsS "$MAILPIT_URL/api/v1/search?query=to:$email" | json 'd["messages"][0]["ID"] if d["messages"] else ""')
    [ -n "$id" ] && break
    sleep 1
  done
  [ -n "$id" ] || fail "no OTP email for $email in Mailpit ($MAILPIT_URL)"
  otp=$(curl -fsS "$MAILPIT_URL/api/v1/message/$id" | json 'd["Subject"].split()[-1]')
  as_json "$user" POST /api/auth/verify-otp "{\"email\":\"$email\",\"otp\":\"$otp\"}" >/dev/null
}

ALICE="alice$RUN_ID"; BOB="bob$RUN_ID"
signup "$ALICE" || fail "sign up $ALICE"
signup "$BOB" || fail "sign up $BOB"
pass "sign up two users"

# Session is an HttpOnly cookie, and no token is exposed in the response.
grep -q "#HttpOnly_.*chirp_session" "$JARS/$ALICE" || fail "session cookie is HttpOnly"
as "$ALICE" "$BASE_URL/api/users/me" | grep -q "\"username\":\"$ALICE\"" || fail "cookie session works"
[ "$(status "$BASE_URL/api/users/me")" = 401 ] || fail "no cookie → 401"
pass "HttpOnly cookie session"

# CSRF: a state-changing request without X-Requested-With is refused.
[ "$(status -b "$JARS/$ALICE" -X POST "$BASE_URL/api/users/lastseen")" = 403 ] || fail "CSRF header required"
pass "CSRF protection"

rm -f "$JARS/$ALICE"
as_json "$ALICE" POST /api/auth/login "{\"email\":\"$ALICE@example.com\",\"password\":\"$PASSWORD\"}" | grep -q '"user"' \
  || fail "login"
pass "login"

BOB_ID=$(as "$ALICE" "$BASE_URL/api/users/search?username=$BOB" | json 'd["user"]["id"]') || fail "search user"
pass "search user by username"

CONVO=$(as_json "$ALICE" POST /api/chats "{\"rId\":\"$BOB_ID\"}" | json 'd["chat"]["messageId"]') || fail "start chat"
for i in 1 2 3; do
  as_json "$ALICE" POST "/api/messages/$CONVO" "{\"text\":\"hello $i\"}" >/dev/null || fail "send message $i"
done
[ "$(as "$BOB" "$BASE_URL/api/messages/$CONVO" | json 'd["messages"][0]["text"]')" = "hello 3" ] \
  || fail "recipient reads message"
pass "start chat, send and receive messages"

PAGE=$(as "$BOB" "$BASE_URL/api/messages/$CONVO?limit=2")
[ "$(echo "$PAGE" | json 'd["hasMore"]')" = "True" ] || fail "first page reports more"
OLDEST=$(echo "$PAGE" | json 'd["messages"][-1]["id"]')
[ "$(as "$BOB" "$BASE_URL/api/messages/$CONVO?limit=2&before=$OLDEST" | json 'd["messages"][0]["text"] + str(d["hasMore"])')" = "hello 1False" ] \
  || fail "older page"
pass "message paging"

URL=$(as "$ALICE" -X POST "$BASE_URL/api/upload" -F "file=@$IMAGE;type=image/png" | json 'd["url"]') || fail "upload image"
case "$URL" in http*) FULL="$URL" ;; *) FULL="$BASE_URL$URL" ;; esac
curl -fsS -o /dev/null "$FULL" || fail "fetch uploaded image ($FULL)"
as_json "$ALICE" POST "/api/messages/$CONVO" "{\"image\":\"$URL\"}" >/dev/null || fail "send own image"
[ "$(as "$BOB" "$BASE_URL/api/messages/$CONVO/media" | json 'd["images"][0]')" = "$URL" ] || fail "media list"
pass "upload image and send it"

# Image URLs must be the user's own uploads.
[ "$(status -b "$JARS/$BOB" -H 'X-Requested-With: x' -H 'content-type: application/json' -X POST \
  "$BASE_URL/api/messages/$CONVO" -d "{\"image\":\"$URL\"}")" = 400 ] || fail "someone else's image rejected"
[ "$(status -b "$JARS/$BOB" -H 'X-Requested-With: x' -H 'content-type: application/json' -X PUT \
  "$BASE_URL/api/users/me" -d '{"avatar":"https://example.com/x.png"}')" = 400 ] || fail "arbitrary avatar URL rejected"
pass "image URLs restricted to own uploads"

as_json "$BOB" POST /api/auth/logout '{}' >/dev/null || fail "logout"
[ "$(status -b "$JARS/$BOB" "$BASE_URL/api/users/me")" = 401 ] || fail "logged out"
pass "logout"

as "$ALICE" -X DELETE "$BASE_URL/api/users/me" >/dev/null || fail "delete account"
[ "$(status "$FULL")" = 404 ] || [ "${URL#http}" != "$URL" ] || fail "deleted user's image removed"
pass "delete account (and its images)"

echo "All smoke tests passed."
