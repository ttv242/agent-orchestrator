#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

cp "$SCRIPT_DIR/termux_relay_8789.py" /root/termux_relay_8789.py
cp "$SCRIPT_DIR/termux-relay-8789.service" /etc/systemd/system/termux-relay-8789.service
touch /var/log/termux-relay-8789.log

systemctl daemon-reload
systemctl enable --now termux-relay-8789.service
sleep 2
systemctl status termux-relay-8789.service --no-pager -l
