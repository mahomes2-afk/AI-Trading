"""종목 찾기 팀이 쓰는 계산 도구: 변동성 카테고리 분류."""
from __future__ import annotations

import math
from statistics import pstdev

HIGH_VOL = "변동성 큰 종목(단타용)"
NORMAL = "일반 종목"

# 최근 20거래일 하루 등락률의 표준편차가 이 값(%) 이상이면 '변동성 큰 종목'
DEFAULT_THRESHOLD_PCT = 3.0


def daily_volatility_pct(closes: list[float], window: int = 20) -> float:
    """최근 window 거래일 하루 등락률(%)의 표준편차. closes 는 오래된 날짜부터."""
    recent = closes[-(window + 1):]
    if len(recent) < 2:
        raise ValueError("종가가 2개 이상 필요해요.")
    returns = [(b / a - 1) * 100 for a, b in zip(recent, recent[1:]) if a > 0]
    return pstdev(returns) if len(returns) > 1 else abs(returns[0])


def categorize(closes: list[float], threshold_pct: float = DEFAULT_THRESHOLD_PCT) -> str:
    vol = daily_volatility_pct(closes)
    return HIGH_VOL if vol >= threshold_pct and not math.isnan(vol) else NORMAL


def split_by_volatility(
    candidates: dict[str, list[float]], threshold_pct: float = DEFAULT_THRESHOLD_PCT
) -> dict[str, list[str]]:
    """{종목코드: 종가목록} 을 받아 카테고리별 종목코드 목록으로 나눠요."""
    result: dict[str, list[str]] = {HIGH_VOL: [], NORMAL: []}
    for code, closes in candidates.items():
        result[categorize(closes, threshold_pct)].append(code)
    return result
