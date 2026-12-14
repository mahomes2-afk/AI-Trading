import importlib.util
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location("us_market", ROOT / "scripts" / "us_market.py")
us = importlib.util.module_from_spec(spec)
spec.loader.exec_module(us)


def test_read_watchlist(tmp_path):
    p = tmp_path / "w.txt"
    p.write_text("# 주석\nnvda\n\nMU 마이크론\n", encoding="utf-8")
    assert us.read_watchlist(p) == ["NVDA", "MU"]


def test_label_setups():
    assert us.label_setups(["breakout_20d", "unknown"]) == ["20일 신고가 돌파", "unknown"]


def test_no_order_tool_vendored():
    assert not (ROOT / "tools" / "day_trader" / "ticket.py").exists()
