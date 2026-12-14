import importlib.util
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location("kiwoom_collect", ROOT / "scripts" / "kiwoom_collect.py")
kc = importlib.util.module_from_spec(spec)
spec.loader.exec_module(kc)


def test_num_and_price():
    assert kc.num("+70,100") == 70100
    assert kc.num("") is None
    assert kc.price("-00176300") == 176300


def test_ma():
    assert kc.ma([10, 20, 30, 40, 50], 5) == 30
    assert kc.ma([1, 2], 5) is None


def test_only_read_apis_allowed():
    assert all(not p.endswith("/ordr") and "acnt" not in p for p in kc.ALLOWED_APIS.values())
    kw = kc.Kiwoom("a", "b")
    with pytest.raises(kc.KiwoomError):
        kw.call("kt10000", {})
