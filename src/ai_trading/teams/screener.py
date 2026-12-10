"""종목 찾기 팀: 관심 종목을 '변동성 큰 종목(단타용)'과 '일반 종목'으로 나누고,
전날 종가와 외국인 순매수·순매도를 그 전날과 비교해요."""
from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

from ..analysis import NORMAL, categorize, daily_volatility_pct
from ..data.kiwoom import DailyBar, ForeignFlow


@dataclass(frozen=True)
class WatchItem:
    stock_code: str
    name: str


def load_watchlist(path: Path) -> list[WatchItem]:
    items = []
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        code, _, name = line.partition(" ")
        items.append(WatchItem(code.strip(), name.strip() or code.strip()))
    return items


@dataclass
class MarketSnapshot:
    category: str
    volatility_pct: float | None = None
    last_close: float | None = None
    prev_close: float | None = None
    last_day: str | None = None
    foreign_last: float | None = None  # 전날 외국인 순매수(+)/순매도(-) 수량
    foreign_prev: float | None = None  # 그 전날

    @property
    def close_change_pct(self) -> float | None:
        if not self.last_close or not self.prev_close:
            return None
        return (self.last_close / self.prev_close - 1) * 100

    def to_text(self) -> str:
        if self.last_close is None:
            return "시세 데이터 없음 (키움 API 키 연결 전)"
        parts = [f"카테고리 {self.category}"]
        if self.volatility_pct is not None:
            parts.append(f"20일 변동성 {self.volatility_pct:.1f}%")
        chg = self.close_change_pct
        parts.append(f"전일({self.last_day}) 종가 {self.last_close:,.0f}원" + (f" ({chg:+.2f}%)" if chg is not None else ""))
        if self.foreign_last is not None:
            parts.append(f"외국인 {describe_flow(self.foreign_last)}")
            if self.foreign_prev is not None:
                parts.append(f"그 전날 {describe_flow(self.foreign_prev)}")
        return ", ".join(parts)


def describe_flow(qty: float) -> str:
    if qty > 0:
        return f"순매수 {qty:,.0f}주"
    if qty < 0:
        return f"순매도 {abs(qty):,.0f}주"
    return "변동 없음"


def build_snapshot(bars: list[DailyBar], flows: list[ForeignFlow]) -> MarketSnapshot:
    """bars 는 오래된 날짜부터, flows 는 최신 날짜부터."""
    closes = [b.close for b in bars if b.close > 0]
    if len(closes) < 2:
        return MarketSnapshot(category=NORMAL)
    snap = MarketSnapshot(
        category=categorize(closes),
        volatility_pct=daily_volatility_pct(closes),
        last_close=closes[-1],
        prev_close=closes[-2],
        last_day=bars[-1].day,
    )
    if flows:
        snap.foreign_last = flows[0].net_qty
        if len(flows) > 1:
            snap.foreign_prev = flows[1].net_qty
    return snap
