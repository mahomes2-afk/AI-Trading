"""버핏 원칙 + 차트 타이밍으로 종목별 매수·매도·보유 신호를 만들어요.

값(내재가치)으로 '무엇을 얼마에' 살지 정하고, 차트로 '언제' 실행할지 정해요.
주문은 하지 않아요. 결과는 참고용 신호예요.
"""
from __future__ import annotations

from dataclasses import dataclass, asdict

# 가격 ÷ 내재가치 구간
STRONG_BUY = 0.6   # 안전마진 40% 이상
BUY = 0.8          # 안전마진 20% 이상
TRIM_1 = 1.3       # 내재가치보다 30% 비싸면 1/3 익절
TRIM_2 = 1.6       # 60% 비싸면 1/3 더 익절
ETF_DIP = -10.0    # 52주 고점 대비 이만큼 떨어지면 ETF 추가 매수 고려
MARKET_FEAR_DAY = -3.0   # 코스피 하루 −3% 이하 (표시용)
MARKET_FEAR_DD = -20.0   # 코스피 고점 대비 −20% 이하 (표시용)


def sma(xs: list[float], n: int) -> float | None:
    return sum(xs[-n:]) / n if len(xs) >= n else None


@dataclass
class Chart:
    close: float
    change_pct: float
    ma5: float | None
    ma20: float | None
    ma200: float | None
    high52: float
    from_high_pct: float
    trend: str          # 상승기 / 하락기 / 횡보
    rebound: bool       # 반등 신호: 종가가 5일선 위 2일 연속 + 5일선 상승 전환
    below_ma5: bool     # 종가가 5일선 아래 (상승 마무리·익절 실행 신호)


def chart_state(closes: list[float]) -> Chart:
    if len(closes) < 22:
        raise ValueError("차트 판단에는 최소 22일 종가가 필요해요")
    c = closes[-1]
    ma5, ma20, ma200 = sma(closes, 5), sma(closes, 20), sma(closes, 200)
    ma5_prev, ma5_prev2 = sma(closes[:-1], 5), sma(closes[:-2], 5)
    above_two = c > ma5 and closes[-2] > ma5_prev
    ma5_up = ma5 > ma5_prev > ma5_prev2 if ma5_prev2 else ma5 > ma5_prev
    long_ma = ma200 if ma200 is not None else ma20
    if c > long_ma and ma5 > ma20:
        trend = "상승기"
    elif c < long_ma:
        trend = "하락기"
    else:
        trend = "횡보"
    high52 = max(closes[-250:])
    return Chart(
        close=c, change_pct=(c / closes[-2] - 1) * 100, ma5=ma5, ma20=ma20, ma200=ma200,
        high52=high52, from_high_pct=(c / high52 - 1) * 100, trend=trend,
        rebound=bool(above_two and ma5_up), below_ma5=c < ma5,
    )


def market_state(kospi: list[float]) -> dict:
    ch = chart_state(kospi)
    fear = ch.change_pct <= MARKET_FEAR_DAY or ch.from_high_pct <= MARKET_FEAR_DD
    return {"close": round(ch.close, 2), "change_pct": round(ch.change_pct, 2),
            "from_high_pct": round(ch.from_high_pct, 1), "trend": ch.trend,
            "fear": fear, "rebound": ch.rebound, "above_ma5": ch.close > ch.ma5}


VIX_CAUTION, VIX_FEAR, VIX_PANIC = 20.0, 30.0, 40.0
CREDIT_CAUTION, CREDIT_STRESS = -3.0, -6.0   # HYG÷IEF 비율, 1년 고점 대비 %


def risk_state(vix: list[float], hyg: list[float], ief: list[float]) -> dict:
    """시장 온도: 미국 변동성 지수(VIX)와 하이일드 채권 대리 지표(HYG÷IEF).

    신용 경색(정크본드가 국채보다 크게 약해짐)이나 VIX 40 이상은 '시스템 위기' 신호로 보고 새 매수를 멈춰요.
    """
    n = min(len(hyg), len(ief))
    ratio = [h / i for h, i in zip(hyg[-n:], ief[-n:])]
    credit = (ratio[-1] / max(ratio[-250:]) - 1) * 100
    v = vix[-1]
    if v >= VIX_PANIC or credit <= CREDIT_STRESS:
        level = "위기"
    elif v >= VIX_FEAR:
        level = "공포"
    elif v >= VIX_CAUTION or credit <= CREDIT_CAUTION:
        level = "주의"
    else:
        level = "안정"
    return {"vix": round(v, 2), "credit_pct": round(credit, 2), "level": level, "halt_buys": level == "위기"}


def _clamp(x: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, x))


def macro_state(short_rate: list[float], long_rate: list[float], usdkrw: list[float], oil: list[float],
                fed: dict | None = None) -> dict:
    """거시 4변수: 금리(미 3개월 국채), 장기국채(미 10년), 원·달러 환율, 유가(WTI).

    3개월(63거래일) 변화와 1년 평균 대비 위치로 '돈줄이 조이는지'를 봐요.
    """
    d63 = lambda xs: xs[-1] - xs[-64] if len(xs) > 64 else 0.0
    pct63 = lambda xs: (xs[-1] / xs[-64] - 1) * 100 if len(xs) > 64 else 0.0
    avg = lambda xs: sum(xs[-250:]) / len(xs[-250:])
    out = {
        "short_rate": round(short_rate[-1], 2), "short_rate_chg": round(d63(short_rate), 2),
        "long_rate": round(long_rate[-1], 2), "long_rate_chg": round(d63(long_rate), 2),
        "usdkrw": round(usdkrw[-1], 1), "usdkrw_vs_avg": round((usdkrw[-1] / avg(usdkrw) - 1) * 100, 1),
        "oil": round(oil[-1], 2), "oil_chg": round(pct63(oil), 1),
    }
    if fed:
        out["fed"] = fed   # 연방기금 선물: 다음 달 예상 금리(near), 6개월 뒤(far), 변화(chg, %p)
    return out


def macro_parts(m: dict) -> dict:
    """금리가 빠르게 오르거나, 원화가 약하거나, 유가가 급등하면 온도를 내려요(돈줄이 조여서 시장이 식기 쉬움)."""
    oc = m["oil_chg"]
    if oc >= 0:
        oil = _clamp(-oc * 0.2, -6, 0)
    elif oc > -30:
        oil = _clamp(-oc * 0.1, 0, 3)   # 기름값이 내리면 수입국 한국에 약간 좋음
    else:
        oil = -3.0                        # 30% 넘게 폭락하면 경기 침체 걱정
    # 금리: 시장이 앞으로 6개월 동안 예상하는 기준금리 변화(FedWatch와 같은 선물). 없으면 지난 3개월 단기금리 변화.
    rate_move = m["fed"]["chg"] if m.get("fed") else m["short_rate_chg"]
    return {
        "short_rate": _clamp(-rate_move * 10, -8, 4),
        "long_rate": _clamp(-m["long_rate_chg"] * 10, -8, 4),
        "usdkrw": _clamp(-m["usdkrw_vs_avg"], -8, 4),
        "oil": oil,
    }


def temperature(bi_pct: float | None, vix: float, credit_pct: float, macro: dict | None = None) -> dict:
    """시장 온도 0~100 (0 공포, 50 적정, 100 과열).

    버핏 지수가 높으면(비쌈) 온도가 오르고, VIX가 높거나 하이일드가 약하면(공포·신용 불안) 내려가요.
    거시 4변수(금리, 장기국채, 환율, 유가)는 돈줄이 조이는 쪽이면 내려가요.
    """
    parts = {
        "vix": _clamp((20 - vix) * 1.5, -20, 15),
        "credit": _clamp(credit_pct * 3, -15, 5),
    }
    if bi_pct is not None:
        parts["buffett"] = _clamp((bi_pct - 100) * 0.5, -25, 25)
    if macro:
        parts.update(macro_parts(macro))
    score = round(_clamp(50 + sum(parts.values()), 0, 100))
    label = "공포" if score < 30 else "서늘" if score < 45 else "적정" if score <= 60 else "더움" if score <= 75 else "과열"
    return {"score": score, "label": label, "parts": {k: round(v, 1) for k, v in parts.items()},
            "buffett_pct": bi_pct, "macro": macro}


def intrinsic_value(v: dict, per_cap: float = 15) -> float:
    """내재가치. 반도체는 두 방식(이익 깎기, 경기 평균 이익)의 평균, 금융주는 PBR 상한을 둬요."""
    iv = v["eps"] * v.get("haircut", 1.0) * per_cap
    if v.get("cycle_eps"):
        avg = sum(v["cycle_eps"]) / len(v["cycle_eps"])
        iv = (iv + avg * per_cap) / 2
    if v.get("bps") and v.get("pbr_cap"):
        iv = min(iv, v["bps"] * v["pbr_cap"])
    return iv


def zone_of(ratio: float) -> str:
    if ratio <= STRONG_BUY:
        return "강한 매수 구간"
    if ratio <= BUY:
        return "매수 구간"
    if ratio < TRIM_1:
        return "보유 구간"
    if ratio < TRIM_2:
        return "1차 익절 구간"
    return "2차 익절 구간"


def stock_signal(ch: Chart, iv: float, market: dict) -> dict:
    """개별 종목 신호. action: 매수 / 매수 대기 / 보유 / 익절 / 익절 대기"""
    ratio = ch.close / iv
    zone = zone_of(ratio)
    levels = {"strong_buy": iv * STRONG_BUY, "buy": iv * BUY, "trim1": iv * TRIM_1, "trim2": iv * TRIM_2}
    ma5 = round(ch.ma5) if ch.ma5 else None
    if ratio <= BUY and market.get("halt_buys"):
        action, why = "매수 대기", f"{zone}이지만 시장 온도가 '위기'(VIX 40 이상 또는 신용 경색)예요. 위기 신호가 풀릴 때까지 새로 사지 않아요."
    elif ratio <= BUY:
        if ch.rebound and market.get("above_ma5", True):
            action, why = "매수", f"{zone}이고 반등 신호(종가가 5일선 위 2일 연속, 5일선 상승 전환)가 나왔고 코스피도 5일선 위예요. 1회분을 사요."
        elif ch.rebound:
            action, why = "매수 대기", f"{zone}이고 종목은 반등 중이지만, 코스피가 아직 5일선 아래예요. 시장도 반등하면 1회분을 사요."
        else:
            action, why = "매수 대기", f"값은 싸요({zone}). 하지만 아직 떨어지는 중이라, 종가가 5일선({ma5:,}원) 위로 2일 연속 올라오고 코스피도 5일선 위면 1회분을 사요."
    elif ratio < TRIM_1:
        action, why = "보유", f"적정 가격 근처예요(내재가치의 {ratio:.0%}). 새로 사지 않고, 갖고 있으면 그대로 둬요. {round(levels['buy']):,}원 아래로 오면 매수 구간이에요."
    else:
        n = "1/3" if ratio < TRIM_2 else "1/3 더"
        if ch.below_ma5:
            action, why = "익절", f"내재가치보다 {ratio - 1:.0%} 비싸고, 종가가 5일선 아래로 내려와 상승이 꺾였어요. 보유 물량의 {n}을 팔아요."
        else:
            action, why = "익절 대기", f"내재가치보다 {ratio - 1:.0%} 비싸요. 상승이 이어지는 동안은 들고 가고, 종가가 5일선 아래로 내려오는 날 {n}을 팔아요."
    return {"action": action, "zone": zone, "ratio": round(ratio, 2), "why": why,
            "levels": {k: round(v) for k, v in levels.items()}}


def etf_signal(ch: Chart, market: dict) -> dict:
    """ETF는 내재가치 대신 '고점 대비 하락 + 반등'으로 사고, 팔지 않아요(연 1회 리밸런싱만)."""
    dip = ch.from_high_pct <= ETF_DIP
    if market.get("halt_buys"):
        return {"action": "매수 대기", "zone": "ETF", "ratio": None, "why": "시장 온도가 '위기'라 위기 신호가 풀릴 때까지 새로 사지 않아요.", "levels": {}}
    if dip and ch.rebound and market.get("above_ma5", True):
        action, why = "매수", f"52주 고점보다 {abs(ch.from_high_pct):.0f}% 싸고 반등 신호가 나왔어요. 1회분을 사요."
    elif dip:
        action, why = "매수 대기", f"52주 고점보다 {abs(ch.from_high_pct):.0f}% 싸요. 종가가 5일선({round(ch.ma5):,}원) 위로 2일 연속 올라오고 코스피도 5일선 위면 1회분을 사요."
    else:
        action, why = "정기 매수", "크게 싸지 않아요. 신호가 20거래일 동안 없으면 1회분을 그냥 사요(버핏이 권하는 꾸준한 지수 투자)."
    return {"action": action, "zone": "ETF", "ratio": None, "why": why, "levels": {}}


def to_dict(ch: Chart) -> dict:
    d = asdict(ch)
    return {k: (round(v, 2) if isinstance(v, float) else v) for k, v in d.items()}
