import pytest

from ai_trading.analysis import HIGH_VOL, NORMAL, daily_volatility_pct, split_by_volatility


def test_calm_stock_is_normal():
    calm = [100 + (i % 2) * 0.5 for i in range(30)]
    swing = [100 if i % 2 == 0 else 110 for i in range(30)]
    result = split_by_volatility({"CALM": calm, "SWING": swing})
    assert result[NORMAL] == ["CALM"]
    assert result[HIGH_VOL] == ["SWING"]


def test_needs_two_prices():
    with pytest.raises(ValueError):
        daily_volatility_pct([100])
