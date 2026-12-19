#!/usr/bin/env bash
# Start the EcoCom dashboard.
#   ./start.sh          -> real ESP32 data via MQTT (default)
#   ./start.sh mock     -> simulated data, no ESP32 needed
# Extra arguments go to the backend, e.g. ./start.sh mqtt --port 8001
set -euo pipefail
cd "$(dirname "$0")/dashboard"

MODE="mqtt"
case "${1:-}" in
  mqtt|mock) MODE="$1"; shift ;;
  ""|--*) ;;
  *) echo "Usage: ./start.sh [mqtt|mock] [--port N]" >&2; exit 1 ;;
esac

# One-time setup: Python environment.
if [[ ! -x backend/.venv/bin/python ]]; then
  echo "==> Creating Python environment (first run only)"
  python -m venv backend/.venv
  backend/.venv/bin/pip install -q -r backend/requirements.txt
fi
# Dependencies added later (e.g. the built-in MQTT broker).
if ! backend/.venv/bin/python -c "import amqtt" 2>/dev/null; then
  echo "==> Installing new backend dependencies"
  backend/.venv/bin/python -m pip install -q -r backend/requirements.txt 2>/dev/null \
    || uv pip install -q -p backend/.venv/bin/python -r backend/requirements.txt
fi

# Build the dashboard when it is missing or the source changed since the last build.
if [[ ! -f frontend/dist/index.html ]] || [[ -n "$(find frontend/src frontend/index.html -newer frontend/dist/index.html -print -quit)" ]]; then
  echo "==> Building dashboard"
  if [[ ! -d frontend/node_modules ]]; then (cd frontend && npm install --silent); fi
  (cd frontend && npm run build --silent >/dev/null)
fi

port_in_use() { (exec 3<>"/dev/tcp/127.0.0.1/$1") 2>/dev/null; }

# MQTT broker: reuse one that is already running (e.g. Mosquitto), otherwise start the
# built-in broker for as long as this script runs.
BROKER_PID=""
if [[ "$MODE" == "mqtt" ]]; then
  if port_in_use 1883; then
    echo "==> MQTT broker: already running on port 1883"
  else
    echo "==> MQTT broker: starting built-in broker on port 1883"
    backend/.venv/bin/amqtt > backend/broker.log 2>&1 &
    BROKER_PID=$!
    for _ in $(seq 20); do port_in_use 1883 && break; sleep 0.25; done
    if ! port_in_use 1883; then
      echo "!!  Broker failed to start, see dashboard/backend/broker.log" >&2
      exit 1
    fi
  fi
fi
cleanup() { [[ -n "$BROKER_PID" ]] && kill "$BROKER_PID" 2>/dev/null || true; }
trap cleanup EXIT

cd backend
ECOCOM_DATA_SOURCE="$MODE" .venv/bin/python -m app "$@" &
APP_PID=$!
# Ctrl+C, closing the terminal or kill: stop the backend gracefully (the EXIT trap stops the broker).
trap 'kill -INT "$APP_PID" 2>/dev/null' INT TERM HUP
wait "$APP_PID" 2>/dev/null || true
wait "$APP_PID" 2>/dev/null || true
