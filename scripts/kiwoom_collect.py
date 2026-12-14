"""키움 REST API 조회 전용 수집기 (사용자 PC에서 실행).

- 키는 윈도우 환경 변수 KIWOOM_APP_KEY / KIWOOM_SECRET_KEY / KIWOOM_MODE(real|mock)에서 읽어요.
  프로세스에 없으면 윈도우 사용자 환경(레지스트리 HKCU\\Environment)에서 읽어요.
- 키와 토큰은 화면·파일 어디에도 남기지 않아요. 끝나면 토큰을 폐기해요.
- 주문·계좌 API는 부르지 않아요(ALLOWED_APIS 밖은 거부).
- 결과: web/data/kiwoom/YYYY-MM-DD.json 과 web/data/kiwoom/latest.json (공개 시세 정보만).

표준 라이브러리만 써요. 실행: python scripts/kiwoom_collect.py [--date YYYYMMDD] [--dry-run]
"""
from __future__ import annotations

import argparse
import json
import os
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "web" / "data" / "kiwoom"
WATCH = ROOT / "config" / "watchlist.txt"
KST = timezone(timedelta(hours=9))

# 조회 전용 API 목록. 여기에 없는 api-id 는 호출하지 않아요.
ALLOWED_APIS = {
    "ka10081": "/api/dostk/chart",      # 주식일봉차트
    "ka10001": "/api/dostk/stkinfo",    # 주식기본정보
    "ka10059": "/api/dostk/stkinfo",    # 종목별투자자기관별
    "ka90009": "/api/dostk/rkinfo",     # 외국인기관매매상위
    "ka10035": "/api/dostk/rkinfo",     # 외인연속순매매상위
    "ka10027": "/api/dostk/rkinfo",     # 전일대비등락률상위
    "ka10032": "/api/dostk/rkinfo",     # 거래대금상위
}
MIN_GAP = 0.4  # 초당 3회 제한보다 여유 있게


class KiwoomError(RuntimeError):
    pass


def num(v) -> float | None:
    """'+70100', '-00176300', '1,200', '' → 숫자. 빈 값은 None."""
    if v is None:
        return None
    t = str(v).replace(",", "").strip()
    if t in ("", "+", "-"):
        return None
    try:
        return float(t)
    except ValueError:
        return None


def price(v) -> float | None:
    """가격 앞의 +/- 는 등락 표시라 절댓값."""
    n = num(v)
    return abs(n) if n is not None else None


def read_env(name: str) -> str:
    val = os.environ.get(name, "")
    if not val and sys.platform == "win32":
        try:
            import winreg
            with winreg.OpenKey(winreg.HKEY_CURRENT_USER, "Environment") as k:
                val, _ = winreg.QueryValueEx(k, name)
        except OSError:
            val = ""
    return (val or "").strip()


def read_watchlist(path: Path = WATCH) -> list[tuple[str, str]]:
    out = []
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        parts = line.split(maxsplit=1)
        out.append((parts[0], parts[1] if len(parts) > 1 else parts[0]))
    return out


class Kiwoom:
    def __init__(self, app_key: str, secret: str, mode: str = "real"):
        if not app_key or not secret:
            raise KiwoomError("KIWOOM_APP_KEY / KIWOOM_SECRET_KEY 가 비어 있어요.")
        self.app_key, self.secret = app_key, secret
        self.domain = "https://mockapi.kiwoom.com" if mode == "mock" else "https://api.kiwoom.com"
        self.token = ""
        self._last = 0.0

    def _http(self, path: str, body: dict, headers: dict) -> tuple[dict, dict]:
        wait = MIN_GAP - (time.monotonic() - self._last)
        if wait > 0:
            time.sleep(wait)
        req = urllib.request.Request(self.domain + path, data=json.dumps(body).encode(), method="POST",
                                     headers={"Content-Type": "application/json;charset=UTF-8", **headers})
        try:
            with urllib.request.urlopen(req, timeout=20) as res:
                data = json.loads(res.read().decode("utf-8"))
                hdr = {k.lower(): v for k, v in res.headers.items()}
        except urllib.error.HTTPError as e:
            try:
                data = json.loads(e.read().decode("utf-8"))
            except Exception:
                raise KiwoomError(f"HTTP {e.code}") from None
            hdr = {}
        self._last = time.monotonic()
        if str(data.get("return_code", "0")) not in ("0", ""):
            raise KiwoomError(f"{data.get('return_code')} {data.get('return_msg', '')}")
        return data, hdr

    def login(self) -> None:
        data, _ = self._http("/oauth2/token", {"grant_type": "client_credentials", "appkey": self.app_key, "secretkey": self.secret}, {})
        self.token = data.get("token", "")
        if not self.token:
            raise KiwoomError("토큰을 받지 못했어요.")

    def logout(self) -> None:
        if self.token:
            try:
                self._http("/oauth2/revoke", {"appkey": self.app_key, "secretkey": self.secret, "token": self.token}, {})
            except KiwoomError:
                pass
            self.token = ""

    def call(self, api_id: str, body: dict, list_key: str | None = None, pages: int = 1) -> dict | list:
        if api_id not in ALLOWED_APIS:
            raise KiwoomError(f"허용되지 않은 API: {api_id}")
        headers = {"api-id": api_id, "authorization": f"Bearer {self.token}"}
        rows: list = []
        data: dict = {}
        for _ in range(pages):
            data, hdr = self._http(ALLOWED_APIS[api_id], body, headers)
            if list_key is None:
                return data
            rows.extend(data.get(list_key) or [])
            if hdr.get("cont-yn") != "Y":
                break
            headers = {**headers, "cont-yn": "Y", "next-key": hdr.get("next-key", "")}
        return rows


def ma(closes: list[float], n: int) -> float | None:
    return round(sum(closes[:n]) / n, 1) if len(closes) >= n else None


def stock_block(kw: Kiwoom, code: str, name: str, base_dt: str) -> dict:
    out: dict = {"code": code, "name": name}
    bars = kw.call("ka10081", {"stk_cd": code, "base_dt": base_dt, "upd_stkpc_tp": "1"}, "stk_dt_pole_chart_qry", pages=2)
    closes = [price(b.get("cur_prc")) for b in bars if price(b.get("cur_prc"))]
    if bars:
        b0 = bars[0]
        out.update({
            "date": b0.get("dt"), "close": price(b0.get("cur_prc")), "open": price(b0.get("open_pric")),
            "high": price(b0.get("high_pric")), "low": price(b0.get("low_pric")), "volume": num(b0.get("trde_qty")),
            "value_mil": num(b0.get("trde_prica")), "change": num(b0.get("pred_pre")),
        })
        chg, close = num(b0.get("pred_pre")), price(b0.get("cur_prc"))
        if chg is not None and close and close != chg:
            # 키움이 준 전일 대비(pred_pre)로 계산해요. 일봉 목록의 둘째 줄은 전 거래일이 아닐 수 있어요.
            out["change_pct"] = round(chg / (close - chg) * 100, 2)
        out.update({"ma5": ma(closes, 5), "ma20": ma(closes, 20), "ma200": ma(closes, 200), "bars": len(closes)})
        if len(bars) > 20:
            vols = [num(b.get("trde_qty")) or 0 for b in bars[1:21]]
            avg = sum(vols) / 20
            out["volume_ratio"] = round((num(b0.get("trde_qty")) or 0) / avg, 2) if avg else None
    info = kw.call("ka10001", {"stk_cd": code})
    out["info"] = {k: num(info.get(k)) for k in ("per", "pbr", "roe", "eps", "bps", "mac", "for_exh_rt")}
    out["info"].update({"high_250": price(info.get("250hgst")), "low_250": price(info.get("250lwst"))})
    inv = kw.call("ka10059", {"dt": base_dt, "stk_cd": code, "amt_qty_tp": "1", "trde_tp": "0", "unit_tp": "1000"}, "stk_invsr_orgn")
    out["investors"] = [
        {"date": r.get("dt"), "individual": num(r.get("ind_invsr")), "foreign": num(r.get("frgnr_invsr")),
         "institution": num(r.get("orgn")), "pension": num(r.get("penfnd_etc"))}
        for r in inv[:5]
    ]
    return out


def collect(kw: Kiwoom, base_dt: str) -> dict:
    data: dict = {"base_dt": base_dt, "stocks": [], "errors": []}
    for code, name in read_watchlist():
        try:
            data["stocks"].append(stock_block(kw, code, name, base_dt))
        except KiwoomError as e:
            data["errors"].append(f"{code} {name}: {e}")
    try:
        rows = kw.call("ka90009", {"mrkt_tp": "000", "amt_qty_tp": "1", "qry_dt_tp": "1", "date": base_dt, "stex_tp": "1"}, "frgnr_orgn_trde_upper")
        pick = lambda p: [{"code": r.get(f"{p}_stk_cd"), "name": r.get(f"{p}_stk_nm"), "amount": num(r.get(f"{p}_amt"))} for r in rows[:10] if r.get(f"{p}_stk_cd")]
        data["flows_top"] = {"foreign_buy": pick("for_netprps"), "foreign_sell": pick("for_netslmt"),
                             "inst_buy": pick("orgn_netprps"), "inst_sell": pick("orgn_netslmt"),
                             "unit": "ka90009 금액 단위(명세: 천만원)"}
    except KiwoomError as e:
        data["errors"].append(f"ka90009: {e}")
    streak = {}
    for tp, key in (("2", "buy"), ("1", "sell")):
        try:
            rows = kw.call("ka10035", {"mrkt_tp": "000", "trde_tp": tp, "base_dt_tp": "1", "stex_tp": "1"}, "for_cont_nettrde_upper")
            streak[key] = [{"code": r.get("stk_cd"), "name": r.get("stk_nm"), "d1": num(r.get("dm1")), "d2": num(r.get("dm2")),
                            "d3": num(r.get("dm3")), "total": num(r.get("tot"))} for r in rows[:10]]
        except KiwoomError as e:
            data["errors"].append(f"ka10035 {key}: {e}")
    data["foreign_streak"] = streak
    movers = {}
    for mk, label in (("001", "kospi"), ("101", "kosdaq")):
        try:
            rows = kw.call("ka10027", {"mrkt_tp": mk, "sort_tp": "1", "trde_qty_cnd": "0000", "stk_cnd": "4", "crd_cnd": "0",
                                       "updown_incls": "1", "pric_cnd": "0", "trde_prica_cnd": "0", "stex_tp": "1"}, "pred_pre_flu_rt_upper")
            movers[label] = [{"code": r.get("stk_cd"), "name": r.get("stk_nm"), "close": price(r.get("cur_prc")),
                              "change_pct": num(r.get("flu_rt"))} for r in rows[:15]]
        except KiwoomError as e:
            data["errors"].append(f"ka10027 {label}: {e}")
    data["top_gainers"] = movers
    try:
        rows = kw.call("ka10032", {"mrkt_tp": "000", "mang_stk_incls": "0", "stex_tp": "1"}, "trde_prica_upper")
        data["top_value"] = [{"code": r.get("stk_cd"), "name": r.get("stk_nm"), "close": price(r.get("cur_prc")),
                              "change_pct": num(r.get("flu_rt")), "value_mil": num(r.get("trde_prica"))} for r in rows[:15]]
    except KiwoomError as e:
        data["errors"].append(f"ka10032: {e}")
    return data


def main() -> int:
    ap = argparse.ArgumentParser(description="키움 조회 전용 수집기")
    ap.add_argument("--date", help="기준일 YYYYMMDD (기본: 오늘, 한국 시간)")
    ap.add_argument("--dry-run", action="store_true", help="파일을 쓰지 않고 요약만 출력")
    args = ap.parse_args()
    base_dt = args.date or datetime.now(KST).strftime("%Y%m%d")
    mode = read_env("KIWOOM_MODE") or "real"
    kw = Kiwoom(read_env("KIWOOM_APP_KEY"), read_env("KIWOOM_SECRET_KEY"), mode)
    try:
        kw.login()
        data = collect(kw, base_dt)
    finally:
        kw.logout()
    data.update({"source": "키움증권 REST API (조회 전용)", "mode": mode,
                 "collected_at": datetime.now(KST).isoformat(timespec="seconds")})
    day = data["stocks"][0]["date"] if data["stocks"] and data["stocks"][0].get("date") else base_dt
    iso = f"{day[:4]}-{day[4:6]}-{day[6:8]}"
    data["date"] = iso
    print(f"기준일 {iso}: 종목 {len(data['stocks'])}개, 오류 {len(data['errors'])}건")
    for e in data["errors"]:
        print(" -", e)
    if args.dry_run:
        return 0
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    text = json.dumps(data, ensure_ascii=False, indent=2) + "\n"
    (OUT_DIR / f"{iso}.json").write_text(text, encoding="utf-8")
    (OUT_DIR / "latest.json").write_text(text, encoding="utf-8")
    print(f"저장: {OUT_DIR / (iso + '.json')}")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except KiwoomError as e:
        print("키움 오류:", e)
        sys.exit(1)
