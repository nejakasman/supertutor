
#!/bin/sh

SCRIPT_DIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"

if [ ! -f "$PROJECT_DIR/.env" ]; then
  echo "Napaka: datoteka .env ne obstaja." >&2
  exit 1
fi

set -a
. "$PROJECT_DIR/.env"
set +a

exec node "$SCRIPT_DIR/dist/index.js"
