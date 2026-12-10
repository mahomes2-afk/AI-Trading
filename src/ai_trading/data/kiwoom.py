"""키움 REST API 클라이언트 (조회 전용, 주문 기능 없음).

명세: docs/kiwoom/kiwoom-rest-api-spec.json
- au10001 접근토큰 발급
- ka10081 주식일봉차트조회 (종가)
- ka10008 주식외국인종목별매매동향 (외국인 보유 변동 = 순매수/순매도 수량)
"""
from __future__ import annotations

from dataclasses import dataclass
from datetime import date

import requests

REAL_DOMAIN = "https://api.kiwoom.com"
MOCK_DOMAIN = "https://mockapi.kiwoom.com"


class KiwoomError(RuntimeError):
    pass


def to_number(value: str | None) -> float:
    """'+70100', '-1,200', '' 같은 문자열을 숫자로."""
    if value is None:
        return 0.0
    text = str(value).replace(",", "").strip()
    if text in ("", "+", "-"):
        return 0.0
    return float(text)


def to_price(value: str | None) -> float:
    """가격은 부호(+/-)가 등락 표시라서 절댓값을 써요."""
    return abs(to_number(value))


@dataclass(frozen=True)
class DailyBar:
    day: str  # YYYYMMDD
    open: float
    high: float
    low: float
    close: float
    volume: float


@dataclass(frozen=True)
class ForeignFlow:
    day: str
    close: float
    net_qty: float  # 외국인 보유 변동 수량. +면 순매수, -면 순매도
    holding_pct: float


class KiwoomClient:
    def __init__(self, app_key: str, app_secret: str, mock: bool = True,
                 session: requests.Session | None = None, timeout: float = 15.0):
        if not app_key or not app_secret:
            raise KiwoomError("KIWOOM_APP_KEY / KIWOOM_APP_SECRET 가 비어 있어요. .env 파일을 확인하세요.")
        self.app_key = app_key
        self.app_secret = app_secret
        self.domain = MOCK_DOMAIN if mock else REAL_DOMAIN
        self.session = session or requests.Session()
        self.timeout = timeout
        self._token: str | None = None

    def _ensure_token(self) -> str:
        if self._token:
            return self._token
        resp = self.session.post(
            f"{self.domain}/oauth2/token",
            json={"grant_type": "client_credentials", "appkey": self.app_key, "secretkey": self.app_secret},
            headers={"Content-Type": "application/json;charset=UTF-8"},
            timeout=self.timeout,
        )
        resp.raise_for_status()
        data = resp.json()
        token = data.get("token")
        if not token:
            raise KiwoomError(f"토큰 발급 실패: {data.get('return_msg')}")
        self._token = token
        return token

    def _post(self, api_id: str, path: str, body: dict) -> dict:
        headers = {
            "Content-Type": "application/json;charset=UTF-8",
            "authorization": f"Bearer {self._ensure_token()}",
            "api-id": api_id,
        }
        resp = self.session.post(f"{self.domain}{path}", json=body, headers=headers, timeout=self.timeout)
        resp.raise_for_status()
        data = resp.json()
        code = data.get("return_code", 0)
        if code not in (0, "0", None):
            raise KiwoomError(f"키움 {api_id} 오류 {code}: {data.get('return_msg')}")
        return data

    def daily_bars(self, stock_code: str, base_day: date | None = None) -> list[DailyBar]:
        """일봉(수정주가). 오래된 날짜부터 정렬해서 돌려줘요."""
        base = (base_day or date.today()).strftime("%Y%m%d")
        data = self._post("ka10081", "/api/dostk/chart",
                          {"stk_cd": stock_code, "base_dt": base, "upd_stkpc_tp": "1"})
        bars = [
            DailyBar(
                day=row["dt"],
                open=to_price(row.get("open_pric")),
                high=to_price(row.get("high_pric")),
                low=to_price(row.get("low_pric")),
                close=to_price(row.get("cur_prc")),
                volume=abs(to_number(row.get("trde_qty"))),
            )
            for row in data.get("stk_dt_pole_chart_qry", [])
        ]
        return sorted(bars, key=lambda b: b.day)

    def foreign_flows(self, stock_code: str) -> list[ForeignFlow]:
        """외국인 매매동향. 최신 날짜부터 정렬해서 돌려줘요."""
        data = self._post("ka10008", "/api/dostk/frgnistt", {"stk_cd": stock_code})
        flows = [
            ForeignFlow(
                day=row["dt"],
                close=to_price(row.get("close_pric")),
                net_qty=to_number(row.get("chg_qty")),
                holding_pct=to_number(row.get("wght")),
            )
            for row in data.get("stk_frgnr", [])
        ]
        return sorted(flows, key=lambda f: f.day, reverse=True)
