# Claude Code Status Line — Subscription Usage with Pastel Color Bars

แสดง usage จริงจาก Claude subscription พร้อม progress bar สี pastel ที่แถบด้านล่างของ Claude Code terminal

## ผลลัพธ์

```
Opus 4.6 │ $3.76 │ Ctx ███░░░░░░░ 33% │ 5h ███░░░░░░░ 33% 3h51m │ Wk █████░░░░░ 47% 2d
```

สี pastel สบายตา:
- 🌿 Mint Green: 0-39% (ปลอดภัย)
- 🩵 Sky Blue: 40-69% (ปานกลาง)
- 🍑 Peach: 70-89% (เตือน)
- 🩷 Coral: 90-100% (วิกฤต)
- 🟣 Lavender: ชื่อ model
- 🩷 Soft Pink: cost

---

## API Endpoint

```
GET https://api.anthropic.com/api/oauth/usage
Authorization: Bearer <oauth_access_token>
```

Response:
```json
{
  "five_hour":        { "utilization": 24.0, "resets_at": "2026-03-10T17:00:00+00:00" },
  "seven_day":        { "utilization": 46.0, "resets_at": "2026-03-13T03:00:00+00:00" },
  "seven_day_sonnet": { "utilization": 2.0,  "resets_at": "2026-03-14T05:00:00+00:00" }
}
```

## OAuth Token (macOS)

```bash
security find-generic-password -s "Claude Code-credentials" -w \
  | python3 -c "import sys,json; print(json.loads(sys.stdin.read())['claudeAiOauth']['accessToken'])"
```

---

## Setup

### 1. สร้าง statusline.py

วางที่: `~/Documents/3-Resource/Claude/Test/claude_usage/statusline.py`

```python
#!/usr/bin/env python3
"""
Claude Code custom status line — subscription usage with pastel colored progress bars.
"""

import json, sys, subprocess, time, os
from pathlib import Path

# ─── Cache ───────────────────────────────────────
_CACHE_FILE = Path.home() / ".claude" / "cache" / "usage_cache.json"
_CACHE_TTL = 60  # seconds

# ─── ANSI Colors (Pastel tones via 256-color) ────
RST = "\033[0m"
BOLD = "\033[1m"
DIM = "\033[2m"
PASTEL_PINK = "\033[38;5;218m"     # soft pink
PASTEL_GREEN = "\033[38;5;151m"    # mint green
PASTEL_YELLOW = "\033[38;5;223m"   # warm peach
PASTEL_RED = "\033[38;5;210m"      # soft coral
PASTEL_CYAN = "\033[38;5;152m"     # soft sky blue
PASTEL_PURPLE = "\033[38;5;183m"   # lavender
PASTEL_WHITE = "\033[38;5;253m"    # soft white
GRAY = "\033[38;5;245m"            # medium gray
GREEN = PASTEL_GREEN
CYAN = PASTEL_CYAN
WHITE = PASTEL_WHITE
BGREEN = PASTEL_GREEN
BYELLOW = PASTEL_YELLOW
BRED = PASTEL_RED
BCYAN = PASTEL_CYAN

# ─── Bar Config ──────────────────────────────────
BAR_WIDTH = 10
BAR_FILLED = "█"
BAR_EMPTY = "░"


def make_bar(pct, width=BAR_WIDTH):
    pct = max(0.0, min(100.0, pct))
    filled = round(width * pct / 100)
    empty = width - filled
    if pct >= 90:
        color = BRED + BOLD
    elif pct >= 70:
        color = BYELLOW
    elif pct >= 40:
        color = BCYAN
    else:
        color = BGREEN
    return f"{color}{BAR_FILLED * filled}{GRAY}{BAR_EMPTY * empty}{RST}"


def make_plain_bar(pct, width=BAR_WIDTH):
    pct = max(0.0, min(100.0, pct))
    filled = round(width * pct / 100)
    return f"{'▓' * filled}{'░' * (width - filled)}"


def get_oauth_token():
    try:
        result = subprocess.run(
            ["security", "find-generic-password", "-s", "Claude Code-credentials", "-w"],
            capture_output=True, text=True, timeout=5,
        )
        if result.returncode != 0:
            return None
        data = json.loads(result.stdout.strip())
        return data.get("claudeAiOauth", {}).get("accessToken")
    except Exception:
        return None


def fetch_usage(token):
    try:
        if _CACHE_FILE.exists():
            cache = json.loads(_CACHE_FILE.read_text())
            if time.time() - cache.get("_ts", 0) < _CACHE_TTL:
                return cache
    except Exception:
        pass
    try:
        import urllib.request
        req = urllib.request.Request(
            "https://api.anthropic.com/api/oauth/usage",
            headers={
                "Accept": "application/json",
                "Content-Type": "application/json",
                "User-Agent": "claude-code/2.0.32",
                "Authorization": f"Bearer {token}",
                "anthropic-beta": "oauth-2025-04-20",
            },
        )
        with urllib.request.urlopen(req, timeout=5) as resp:
            data = json.loads(resp.read().decode())
        data["_ts"] = time.time()
        _CACHE_FILE.parent.mkdir(parents=True, exist_ok=True)
        _CACHE_FILE.write_text(json.dumps(data))
        return data
    except Exception:
        try:
            if _CACHE_FILE.exists():
                return json.loads(_CACHE_FILE.read_text())
        except Exception:
            pass
        return None


def fmt_reset(resets_at):
    if not resets_at:
        return ""
    try:
        from datetime import datetime, timezone
        reset_dt = datetime.fromisoformat(resets_at)
        now = datetime.now(timezone.utc)
        total_sec = int((reset_dt - now).total_seconds())
        if total_sec <= 0:
            return "now"
        hours = total_sec // 3600
        minutes = (total_sec % 3600) // 60
        if hours > 24:
            return f"{hours // 24}d"
        if hours > 0:
            return f"{hours}h{minutes}m"
        return f"{minutes}m"
    except Exception:
        return ""


def pct_color(pct):
    if pct >= 90: return BRED + BOLD
    if pct >= 70: return BYELLOW
    if pct >= 40: return CYAN
    return GREEN


def main():
    try:
        data = json.loads(sys.stdin.read())
    except Exception:
        print("? | err")
        return

    model_name = data.get("model", {}).get("display_name", "?")
    cost_usd = data.get("cost", {}).get("total_cost_usd", 0)
    ctx_pct = data.get("context_window", {}).get("used_percentage", 0)

    token = get_oauth_token()
    usage = fetch_usage(token) if token else None

    use_ansi = os.environ.get("CLAUDE_STATUSLINE_PLAIN", "") != "1"

    if usage:
        fh = usage.get("five_hour") or {}
        sd = usage.get("seven_day") or {}
        s_pct = fh.get("utilization", 0)
        w_pct = sd.get("utilization", 0)
        s_reset = fmt_reset(fh.get("resets_at"))
        w_reset = fmt_reset(sd.get("resets_at"))

        if use_ansi:
            parts = [
                f"{PASTEL_PURPLE}{model_name}{RST}",
                f"{PASTEL_PINK}${cost_usd:.2f}{RST}",
                f"{GRAY}Ctx{RST} {make_bar(ctx_pct)} {pct_color(ctx_pct)}{ctx_pct}%{RST}",
                f"{GRAY}5h{RST} {make_bar(s_pct)} {pct_color(s_pct)}{s_pct:.0f}%{RST} {GRAY}{s_reset}{RST}",
                f"{GRAY}Wk{RST} {make_bar(w_pct)} {pct_color(w_pct)}{w_pct:.0f}%{RST} {GRAY}{w_reset}{RST}",
            ]
        else:
            s_icon = "🔴" if s_pct >= 90 else "🟡" if s_pct >= 70 else "🟢"
            w_icon = "🔴" if w_pct >= 90 else "🟡" if w_pct >= 70 else "🟢"
            parts = [
                model_name, f"${cost_usd:.2f}", f"Ctx:{ctx_pct}%",
                f"5h {s_icon}{make_plain_bar(s_pct)} {s_pct:.0f}% {s_reset}",
                f"Wk {w_icon}{make_plain_bar(w_pct)} {w_pct:.0f}% {w_reset}",
            ]
    else:
        parts = [model_name, f"${cost_usd:.4f}", f"Ctx:{ctx_pct}%"]

    print(" │ ".join(parts))


if __name__ == "__main__":
    main()
```

### 2. ทำให้ executable

```bash
chmod +x ~/Documents/3-Resource/Claude/Test/claude_usage/statusline.py
```

### 3. อัปเดต ~/.claude/settings.json

```json
{
  "statusLine": {
    "type": "command",
    "command": "python3 /Users/xnos/Documents/3-Resource/Claude/Test/claude_usage/statusline.py"
  }
}
```

### 4. Restart Claude Code session

---

## ปรับแต่ง

| ตัวแปร | ค่า | หมายเหตุ |
|--------|------|---------|
| `_CACHE_TTL` | `60` | Cache API response กี่วินาที |
| `BAR_WIDTH` | `10` | ความกว้าง progress bar |
| `CLAUDE_STATUSLINE_PLAIN=1` | env var | ปิดสี ใช้ emoji แทน |

## ถ้า ANSI ไม่ render

ตั้ง env var ใน `~/.claude/settings.json`:

```json
{
  "env": {
    "CLAUDE_STATUSLINE_PLAIN": "1"
  }
}
```

ผลลัพธ์จะเป็น emoji + Unicode bar:
```
Opus 4.6 │ $3.76 │ Ctx:33% │ 5h 🟢▓▓▓░░░░░░░ 33% 3h51m │ Wk 🟢▓▓▓▓▓░░░░░ 47% 2d
```

## หมายเหตุ

- API เป็น **undocumented** — อาจเปลี่ยนได้
- OAuth token ถูก refresh อัตโนมัติโดย Claude Code
- `--no-chrome` hardcoded ใน VS Code extension — Chrome browser tools ใช้ได้เฉพาะ Terminal/Desktop app
- Feature request: [#13585](https://github.com/anthropics/claude-code/issues/13585)

## Sources

- [How to Show Claude Code Usage Limits in Your Statusline](https://codelynx.dev/posts/claude-code-usage-limits-statusline)
- [GitHub Issue #13585](https://github.com/anthropics/claude-code/issues/13585)
- [IgniteStudios/claude-usage-tool](https://github.com/IgniteStudiosLtd/claude-usage-tool)
