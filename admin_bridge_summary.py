import json
import re
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
LOG_FILE = BASE_DIR / "clicks.log"
OUT_FILE = BASE_DIR / "admin_click_summary.json"

LINE_PATTERN = re.compile(
    r"^(?P<ts>[^|]+)\s*\|\s*sub_id=(?P<sub_id>[^|]+)\s*\|\s*char=(?P<char>[^|]+)\s*\|\s*workflow=(?P<workflow>[^|]+)\s*\|"
)

def parse_clicks(log_path: Path) -> dict:
    by_sub = Counter()
    by_char = Counter()
    by_workflow = Counter()
    total = 0

    if not log_path.exists():
        return {
            "generated_at": datetime.now(timezone.utc).isoformat(),
            "total_clicks": 0,
            "by_character": {},
            "by_workflow": {},
            "by_sub_id": {},
        }

    with log_path.open("r", encoding="utf-8", errors="replace") as f:
        for raw_line in f:
            line = raw_line.strip()
            if not line:
                continue
            match = LINE_PATTERN.match(line)
            if not match:
                continue
            total += 1
            sub_id = match.group("sub_id").strip()
            char = match.group("char").strip()
            workflow = match.group("workflow").strip()

            by_sub[sub_id] += 1
            by_char[char] += 1
            by_workflow[workflow] += 1

    return {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "total_clicks": total,
        "by_character": dict(by_char.most_common()),
        "by_workflow": dict(by_workflow.most_common()),
        "by_sub_id": dict(by_sub.most_common()),
    }

def main() -> None:
    summary = parse_clicks(LOG_FILE)
    OUT_FILE.write_text(json.dumps(summary, indent=2, ensure_ascii=False), encoding="utf-8")
    print(json.dumps(summary, indent=2, ensure_ascii=False))

if __name__ == "__main__":
    main()
