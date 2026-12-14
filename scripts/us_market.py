"""미국장 탭 데이터 만들기: web/data/us_latest.json

tools/day_trader 의 읽기 전용 스크립트(스캔, 뉴스, 의원 거래 신고, SEC 재무)를 실행해
사이트가 읽는 JSON 한 파일로 모아요. 주문은 하지 않아요.
"""
from __future__ import annotations

import json
import os
import subprocess
import sys
import tempfile
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TOOLS = ROOT / "tools" / "day_trader"
OUT = ROOT / "web" / "data" / "us_latest.json"
WATCH = ROOT / "config" / "us_watchlist.txt"

SETUP_KO = {
    "breakout_20d": "20일 신고가 돌파",
    "reclaim_ma20": "20일선 회복",
    "pullback_ma20": "20일선 눌림",
    "oversold_bounce": "과매도 반등",
    "gap_up": "갭 상승",
    "gap_down": "갭 하락",
    "volume_surge": "거래량 급증",
}


def read_watchlist(path: Path = WATCH) -> list[str]:
    out = []
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if line and not line.startswith("#"):
            out.append(line.split()[0].upper())
    return out


def run_tool(script: str, args: list[str], workdir: Path, timeout: int = 180) -> dict | list | None:
    """스크립트를 격리 모드(-I)로 실행하고 JSON 출력을 돌려줘요. 실패하면 None."""
    cmd = [sys.executable, "-I", str(TOOLS / script), *args]
    try:
        res = subprocess.run(cmd, cwd=workdir, capture_output=True, text=True, timeout=timeout)
    except subprocess.TimeoutExpired:
        return None
    text = res.stdout.strip()
    if not text:
        return None
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        return None


def label_setups(setups: list[str]) -> list[str]:
    return [SETUP_KO.get(s, s) for s in setups]


def build(today: date | None = None) -> dict:
    today = today or date.today()
    tickers = read_watchlist()
    notes: list[str] = []
    with tempfile.TemporaryDirectory() as tmp:
        work = Path(tmp)
        scan = run_tool("scan.py", ["daily", "--symbols", ",".join(tickers), "--json"], work) or {}
        news = run_tool("news.py", ["--tickers", *tickers, "--hours", "48", "--no-sec", "--json", "--dry-run"], work) or {}
        since = (today - timedelta(days=30)).isoformat()
        ptr = run_tool("ptr.py", ["index", "--since", since, "--json"], work) or []
        facts = None
        if os.environ.get("SEC_USER_AGENT"):
            facts = run_tool("facts.py", [*tickers, "--json"], work)
        else:
            notes.append("SEC 재무 숫자는 연락처(User-Agent)가 필요해서 아직 비어 있어요.")

    hits = [
        {
            "symbol": h.get("symbol"),
            "setups": label_setups(h.get("setups") or []),
            "price": h.get("price"),
            "rsi": h.get("rsi"),
            "close_date": h.get("close_date"),
        }
        for h in (scan.get("hits") or [])
    ]
    moves = sorted(
        [
            {"symbol": m.get("ticker"), "price": m.get("price"), "pct": m.get("pct"), "moving": bool(m.get("moving"))}
            for m in (news.get("moves") or [])
        ],
        key=lambda m: -(abs(m["pct"]) if isinstance(m["pct"], (int, float)) else 0),
    )
    headlines = []
    for it in (news.get("items") or [])[:12]:
        headlines.append({
            "ticker": it.get("ticker"),
            "title": it.get("title"),
            "source": it.get("source"),
            "link": it.get("link"),
            "time": it.get("time"),
            "ko": "",
        })
    filings = [
        {"name": p.get("name"), "district": p.get("district"), "filed": p.get("filed"), "url": p.get("url")}
        for p in (ptr if isinstance(ptr, list) else [])
        if p.get("type") == "P"
    ][:15]
    pelosi = [f for f in filings if "Pelosi" in (f.get("name") or "")]

    return {
        "updated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "as_of": scan.get("as_of") or "",
        "watchlist": tickers,
        "analyst": facts or [],
        "scan": {"hits": hits, "scanned": scan.get("scanned"), "note": "스캔은 조건에 맞는 차트 목록이지 매수 추천이 아니에요."},
        "moves": moves,
        "news": headlines,
        "congress": {"filings": filings, "pelosi": pelosi, "since": (today - timedelta(days=30)).isoformat()},
        "summary": [],
        "night": {"candidates": [], "rules": [], "note": ""},
        "notes": notes,
        "disclaimer": "참고용 정보이며 투자 권유가 아니에요. 자동 주문은 하지 않아요.",
    }


def main() -> None:
    data = build()
    old = json.loads(OUT.read_text(encoding="utf-8")) if OUT.exists() else {}
    # Claude 가 손으로 채우는 칸(한국어 요약, 밤 단타 후보)은 유지해요.
    for key in ("summary", "night"):
        if old.get(key):
            data[key] = old[key]
    OUT.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"저장: {OUT} (스캔 {len(data['scan']['hits'])}개, 뉴스 {len(data['news'])}개, 의원 신고 {len(data['congress']['filings'])}건)")


if __name__ == "__main__":
    main()
