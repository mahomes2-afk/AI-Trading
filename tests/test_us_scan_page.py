from scripts.us_scan_page import build


def test_groups_sorted_by_dollar_volume_and_tonight_kept():
    src = {"created_at": "t", "as_of": "d", "universe": 10, "scanned": 5, "failed": 1,
           "hits": [{"symbol": "A", "setups": ["oversold"], "price": 10, "volume": 1},
                    {"symbol": "B", "setups": ["oversold", "oversold_bounce"], "price": 5, "volume": 100}]}
    out = build(src, {"tonight": {"status": "done"}})
    g = {x["key"]: x for x in out["groups"]}
    assert [r["symbol"] for r in g["oversold"]["top"]] == ["B", "A"]
    assert g["oversold_bounce"]["count"] == 1 and g["bull_flag"]["count"] == 0
    assert out["matched"] == 2 and out["tonight"] == {"status": "done"}
