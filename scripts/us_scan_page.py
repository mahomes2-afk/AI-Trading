"""PC의 trader-scanner 결과(trader/watchlist.json)를 사이트 '단타 스캐너' 페이지용
web/data/us_scan.json 으로 줄여서 옮긴다.

- 조건(setup)마다 거래대금(가격 × 거래량) 상위 TOP_N 개만 남긴다.
- 기존 us_scan.json 의 손으로 채운 'tonight'(오늘 밤 7단계 결과)는 그대로 둔다.
- 주문 관련 정보는 다루지 않는다(읽기 전용 스캔 결과만).

사용: python scripts/us_scan_page.py <watchlist.json 경로>
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "web" / "data" / "us_scan.json"
TOP_N = 15

SETUP_KO = {
    "breakout_20d": ("20일 신고가 돌파", "최근 20일 중 가장 높은 종가를 넘었어요."),
    "bull_flag": ("불 플래그", "크게 오른 뒤 좁게 쉬는 깃발 모양이에요."),
    "reclaim_ma20": ("20일선 회복", "20일 평균선 아래에 있다가 다시 위로 올라왔어요."),
    "oversold": ("과매도 (RSI 30 미만)", "많이 떨어져서 RSI가 30 아래예요. 더 떨어질 수도 있어요."),
    "oversold_bounce": ("과매도 반등", "과매도 구간에서 오르기 시작했어요."),
}


def build(src: dict, old: dict | None = None) -> dict:
    hits = src.get("hits") or []
    groups = []
    for key, (name, desc) in SETUP_KO.items():
        rows = [h for h in hits if key in (h.get("setups") or [])]
        rows.sort(key=lambda h: (h.get("price") or 0) * (h.get("volume") or 0), reverse=True)
        groups.append({
            "key": key, "name": name, "desc": desc, "count": len(rows),
            "top": [{
                "symbol": h.get("symbol"), "price": h.get("price"), "rsi": h.get("rsi"),
                "volume": h.get("volume"), "setups": h.get("setups") or [],
                "value_musd": round((h.get("price") or 0) * (h.get("volume") or 0) / 1e6, 1),
            } for h in rows[:TOP_N]],
        })
    out = {
        "scanned_at": src.get("created_at"),
        "as_of": src.get("as_of"),
        "universe": src.get("universe"),
        "scanned": src.get("scanned"),
        "failed": src.get("failed"),
        "matched": len(hits),
        "filters": src.get("filters") or {},
        "source": src.get("source"),
        "groups": groups,
        "tonight": (old or {}).get("tonight") or {"status": "pending", "date": None},
    }
    return out


def main(argv: list[str]) -> int:
    if len(argv) != 2:
        print(__doc__)
        return 2
    src = json.loads(Path(argv[1]).read_text(encoding="utf-8"))
    old = json.loads(OUT.read_text(encoding="utf-8")) if OUT.exists() else None
    OUT.write_text(json.dumps(build(src, old), ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"wrote {OUT}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
