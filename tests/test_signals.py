import pytest

from ai_trading.signals import chart_state, etf_signal, intrinsic_value, macro_parts, risk_state, stock_signal, temperature, zone_of

CALM = {"fear": False}
FEAR = {"fear": True}


def falling(n=220, start=200.0, step=0.5):
    return [start - i * step for i in range(n)]


def bounce():
    xs = falling()
    return xs + [xs[-1] + 3, xs[-1] + 6, xs[-1] + 9]


def test_intrinsic_value_applies_haircut_and_per_cap():
    assert intrinsic_value({"eps": 1000, "haircut": 0.5}) == 7500
    assert intrinsic_value({"eps": 1000}) == 15000


@pytest.mark.parametrize("ratio,zone", [(0.5, "강한 매수 구간"), (0.7, "매수 구간"), (1.0, "보유 구간"), (1.4, "1차 익절 구간"), (2.0, "2차 익절 구간")])
def test_zones(ratio, zone):
    assert zone_of(ratio) == zone


def test_cheap_but_falling_waits_for_rebound():
    ch = chart_state(falling())
    assert ch.trend == "하락기" and not ch.rebound
    s = stock_signal(ch, iv=ch.close / 0.7, market=CALM)
    assert s["action"] == "매수 대기"


def test_cheap_and_rebounding_buys():
    ch = chart_state(bounce())
    assert ch.rebound
    assert stock_signal(ch, iv=ch.close / 0.7, market=CALM)["action"] == "매수"


def test_no_falling_knife_even_in_market_fear():
    ch = chart_state(falling())
    assert stock_signal(ch, iv=ch.close / 0.5, market=FEAR)["action"] == "매수 대기"


def test_rebound_waits_when_market_below_ma5():
    ch = chart_state(bounce())
    assert stock_signal(ch, iv=ch.close / 0.7, market={"fear": False, "above_ma5": False})["action"] == "매수 대기"


def test_cyclical_uses_average_of_two_methods_and_financial_pbr_cap():
    assert intrinsic_value({"eps": 1000, "haircut": 0.5, "cycle_eps": [100, 300]}) == (7500 + 3000) / 2
    assert intrinsic_value({"eps": 1000, "bps": 4000, "pbr_cap": 2.0}) == 8000


def test_overvalued_rising_holds_until_ma5_break():
    up = [100 + i for i in range(220)]
    ch = chart_state(up)
    assert stock_signal(ch, iv=ch.close / 1.4, market=CALM)["action"] == "익절 대기"
    down = up + [up[-1] - 20]
    ch2 = chart_state(down)
    assert stock_signal(ch2, iv=ch2.close / 1.4, market=CALM)["action"] == "익절"


def test_fair_price_holds():
    ch = chart_state(falling())
    assert stock_signal(ch, iv=ch.close, market=CALM)["action"] == "보유"


def test_etf_dip_waits_then_buys():
    assert etf_signal(chart_state(falling()), CALM)["action"] == "매수 대기"
    assert etf_signal(chart_state(bounce()), CALM)["action"] == "매수"
    assert etf_signal(chart_state([100.0] * 220), CALM)["action"] == "정기 매수"


def test_needs_enough_history():
    with pytest.raises(ValueError):
        chart_state([1.0] * 10)


def test_risk_state_levels():
    flat = [100.0] * 260
    assert risk_state([15.0], flat, flat)["level"] == "안정"
    assert risk_state([25.0], flat, flat)["level"] == "주의"
    assert risk_state([32.0], flat, flat)["level"] == "공포"
    crash = flat[:-1] + [92.0]
    r = risk_state([18.0], crash, flat)
    assert r["level"] == "위기" and r["halt_buys"]


def test_crisis_halts_new_buys():
    ch = chart_state(bounce())
    m = {"fear": True, "above_ma5": True, "halt_buys": True}
    assert stock_signal(ch, iv=ch.close / 0.5, market=m)["action"] == "매수 대기"
    assert etf_signal(ch, m)["action"] == "매수 대기"


def test_temperature_combines_indicators():
    assert temperature(None, 20.0, 0.0)["score"] == 50
    hot = temperature(150.0, 12.0, 0.0)
    assert hot["score"] > 75 and hot["label"] == "과열"
    cold = temperature(80.0, 45.0, -8.0)
    assert cold["score"] < 30 and cold["label"] == "공포"


def test_macro_tightening_cools_temperature():
    calm = {"short_rate_chg": 0.0, "long_rate_chg": 0.0, "usdkrw_vs_avg": 0.0, "oil_chg": 0.0}
    tight = {"short_rate_chg": 1.0, "long_rate_chg": 0.8, "usdkrw_vs_avg": 8.0, "oil_chg": 40.0}
    assert temperature(None, 20.0, 0.0, calm)["score"] == 50
    assert temperature(None, 20.0, 0.0, tight)["score"] < 25
    assert macro_parts({**calm, "oil_chg": -40.0})["oil"] == -3.0
    assert macro_parts({**calm, "oil_chg": -20.0})["oil"] == 2.0


def test_fed_expectation_overrides_short_rate_change():
    base = {"short_rate_chg": 0.0, "long_rate_chg": 0.0, "usdkrw_vs_avg": 0.0, "oil_chg": 0.0}
    assert macro_parts({**base, "fed": {"near": 4.0, "far": 4.5, "chg": 0.5}})["short_rate"] == -5.0
    assert macro_parts({**base, "fed": {"near": 4.5, "far": 4.0, "chg": -0.5}})["short_rate"] == 4.0
