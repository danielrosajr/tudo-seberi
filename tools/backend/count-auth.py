"""Reduzir o fluxo de log local a uma contagem. Nunca reproduzir linhas."""
import json
import sys

failures = 0
for line in sys.stdin:
    try:
        event = json.loads(line)
        if not isinstance(event, dict) or str(event.get("msg", "")).lower() != "request completed":
            continue
        if str(event.get("path", "")).startswith(("/token", "/factors", "/verify", "/recover")):
            failures += int(event.get("status", 0)) >= 400
    except (TypeError, ValueError):
        continue
print(failures)
