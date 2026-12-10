import json
import os
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
ENV_FILE = BASE_DIR / ".env"
LOG_FILE = BASE_DIR / "ams_health.log"
STATUS_FILE = BASE_DIR / "ams_health_status.json"


class NoRedirectHandler(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def load_env_endpoint() -> str:
    endpoint = os.environ.get("AMS_ENDPOINT", "").strip()
    if endpoint:
        return endpoint.rstrip("/")

    if ENV_FILE.exists():
        for raw_line in ENV_FILE.read_text(encoding="utf-8", errors="replace").splitlines():
            line = raw_line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, val = line.split("=", 1)
            if key.strip() == "AMS_ENDPOINT":
                return val.strip().strip('"').strip("'").rstrip("/")

    return ""


def probe_url(url: str, expected_codes: set[int], timeout: int = 15) -> dict:
    opener = urllib.request.build_opener(NoRedirectHandler())
    req = urllib.request.Request(
        url,
        headers={"User-Agent": "AMS-Health-Monitor/1.0 (+Termux)"},
        method="GET",
    )
    started = datetime.now(timezone.utc)
    try:
        with opener.open(req, timeout=timeout) as resp:
            code = resp.getcode()
            body = resp.read(2048).decode("utf-8", errors="replace")
            elapsed_ms = int((datetime.now(timezone.utc) - started).total_seconds() * 1000)
            ok = code in expected_codes
            detail = f"HTTP {code}"
            if "/api/characters" in url and ok:
                try:
                    parsed = json.loads(body)
                    count = len(parsed) if isinstance(parsed, list) else 0
                    detail = f"HTTP {code} (characters={count})"
                except json.JSONDecodeError:
                    ok = False
                    detail = f"HTTP {code} (invalid JSON)"
            return {
                "url": url,
                "ok": ok,
                "status": code,
                "latency_ms": elapsed_ms,
                "detail": detail,
            }
    except urllib.error.HTTPError as err:
        elapsed_ms = int((datetime.now(timezone.utc) - started).total_seconds() * 1000)
        code = err.code
        location = err.headers.get("Location", "") if err.headers else ""
        ok = code in expected_codes
        detail = f"HTTP {code}" + (f" -> {location[:80]}" if location else "")
        return {
            "url": url,
            "ok": ok,
            "status": code,
            "latency_ms": elapsed_ms,
            "detail": detail,
        }
    except Exception as exc:
        elapsed_ms = int((datetime.now(timezone.utc) - started).total_seconds() * 1000)
        return {
            "url": url,
            "ok": False,
            "status": None,
            "latency_ms": elapsed_ms,
            "detail": f"ERROR: {exc}",
        }


def main() -> None:
    endpoint = load_env_endpoint()
    if not endpoint:
        raise SystemExit(
            "RALAT: AMS_ENDPOINT belum ditetapkan. Tambah AMS_ENDPOINT=https://... ke .env atau export AMS_ENDPOINT."
        )

    checks = [
        probe_url(f"{endpoint}/", {200}),
        probe_url(f"{endpoint}/api/characters", {200}),
        probe_url(f"{endpoint}/go?sub=adm_health_check", {301, 302}),
    ]

    all_ok = all(item["ok"] for item in checks)
    now_iso = datetime.now(timezone.utc).isoformat()

    summary = ", ".join(f"{c['detail']} ({c['latency_ms']}ms)" for c in checks)
    overall = "OK" if all_ok else "FAIL"
    log_line = f"{now_iso} | status={overall} | endpoint={endpoint} | {summary}\n"

    with LOG_FILE.open("a", encoding="utf-8") as f:
        f.write(log_line)

    status_payload = {
        "checked_at": now_iso,
        "endpoint": endpoint,
        "overall": overall,
        "checks": checks,
    }
    STATUS_FILE.write_text(json.dumps(status_payload, indent=2, ensure_ascii=False), encoding="utf-8")
    print(log_line.strip())


if __name__ == "__main__":
    main()
