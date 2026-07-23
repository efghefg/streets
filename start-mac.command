#!/bin/bash
set -e
cd "$(dirname "$0")"
PORT=8080
(sleep 1; open "http://localhost:${PORT}") &
echo "Urban Beauty Tournament: http://localhost:${PORT}"
echo "Чтобы остановить сервер, нажмите Control+C."
python3 -m http.server "$PORT"
