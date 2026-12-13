"""포트폴리오 종목별 매수·매도·보유 신호를 만들어 web/data/signals.json 에 저장해요.

사용법:  python scripts/portfolio_signals.py
가격은 Yahoo Finance 공개 일봉(종가)을 써요. 키움이 연결되면 키움 시세로 바꿀 수 있어요.
내재가치 재료는 config/valuation.json 에서 고쳐요. 주문은 하지 않아요.
"""
import json
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

import requests

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))

from ai_trading.signals import chart_state, etf_signal, intrinsic_value, macro_state, market_state, risk_state, temperature, stock_signal, to_dict  # noqa: E402

KST = timezone(timedelta(hours=9))


def closes(symbol: str) -> tuple[list[float], str]:
    url = f"https://query2.finance.yahoo.com/v8/finance/chart/{symbol}?range=1y&interval=1d"
    r = requests.get(url, headers={"User-Agent": "Mozilla/5.0"}, timeout=20)
    r.raise_for_status()
    res = r.json()["chart"]["result"][0]
    pairs = [(t, c) for t, c in zip(res["timestamp"], res["indicators"]["quote"][0]["close"]) if c]
    last = datetime.fromtimestamp(pairs[-1][0], KST).strftime("%Y-%m-%d")
    return [c for _, c in pairs], last


MONTH_CODES = "FGHJKMNQUVXZ"


def fed_expectation(today: datetime) -> dict | None:
    """CME FedWatch가 쓰는 것과 같은 30일 연방기금 선물로, 시장이 예상하는 미국 기준금리 변화를 계산해요.

    다음 달 계약의 금리(현재 예상)와 6개월 뒤 계약의 금리를 비교해요. 금리 = 100 − 선물 가격.
    """
    def sym(y: int, m: int) -> str:
        y, m = y + (m - 1) // 12, (m - 1) % 12 + 1
        return f"ZQ{MONTH_CODES[m - 1]}{y % 100:02d}.CBT"
    try:
        near = 100 - closes(sym(today.year, today.month + 1))[0][-1]
        far = 100 - closes(sym(today.year, today.month + 7))[0][-1]
    except (requests.RequestException, KeyError, IndexError, TypeError):
        return None
    return {"near": round(near, 3), "far": round(far, 3), "chg": round(far - near, 3)}


def latest_buffett_indicator() -> float | None:
    """가장 최근 아침 브리핑에 버핏 지수가 있으면 가져와요(없으면 None)."""
    try:
        idx = json.loads((ROOT / "web" / "data" / "index.json").read_text(encoding="utf-8"))
        for d in sorted(idx.get("dates", []), reverse=True):
            m = json.loads((ROOT / "web" / "data" / f"{d}.json").read_text(encoding="utf-8")).get("market") or {}
            if isinstance(m.get("buffett_indicator_pct"), (int, float)):
                return float(m["buffett_indicator_pct"])
    except (OSError, ValueError):
        pass
    return None


def main() -> int:
    cfg = json.loads((ROOT / "config" / "valuation.json").read_text(encoding="utf-8"))
    k, kdate = closes("%5EKS11")
    market = market_state(k)
    risk = risk_state(closes("%5EVIX")[0], closes("HYG")[0], closes("IEF")[0])
    market.update(risk=risk, halt_buys=risk["halt_buys"])
    macro = macro_state(closes("%5EIRX")[0], closes("%5ETNX")[0], closes("KRW%3DX")[0], closes("CL%3DF")[0],
                        fed=fed_expectation(datetime.now(KST)))
    market["temperature"] = temperature(latest_buffett_indicator(), risk["vix"], risk["credit_pct"], macro)
    out = {"generated_at": datetime.now(KST).isoformat(timespec="minutes"), "price_date": kdate,
           "market": market, "items": []}
    for code, v in cfg["stocks"].items():
        c, _ = closes(f"{code}.KS")
        ch = chart_state(c)
        iv = intrinsic_value(v, cfg.get("per_cap", 15))
        s = stock_signal(ch, iv, market)
        note = f"{v['eps_basis']} × PER 15"
        if v.get("haircut", 1.0) < 1:
            note = f"{v['eps_basis']}에서 이익 {round((1 - v['haircut']) * 100)}% 깎음 × PER 15"
        if v.get("cycle_eps"):
            note += f", 그리고 {v['cycle_basis']} × PER 15, 두 값의 평균"
        if v.get("pbr_cap"):
            note += f", 단 {v['bps_basis']} × PBR {v['pbr_cap']:g}배를 넘지 않게"
        out["items"].append({"code": code, "name": v["name"], "type": "stock", "intrinsic": round(iv),
                             "eps_basis": v["eps_basis"], "iv_note": note, "haircut": v.get("haircut", 1.0), "as_of": v["as_of"],
                             "source": v.get("source"), "chart": to_dict(ch), **s})
    for code, v in cfg["etfs"].items():
        c, _ = closes(f"{code}.KS")
        ch = chart_state(c)
        out["items"].append({"code": code, "name": v["name"], "type": "etf", "chart": to_dict(ch), **etf_signal(ch, market)})
    path = ROOT / "web" / "data" / "signals.json"
    path.write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
    for it in out["items"]:
        print(f"{it['name']}: {it['action']} ({it['zone']})")
    print(f"저장: {path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
