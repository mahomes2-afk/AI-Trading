import pytest

from ai_trading.data.kiwoom import KiwoomClient, KiwoomError, to_number, to_price


class Resp:
    def __init__(self, data):
        self.data = data

    def raise_for_status(self):
        pass

    def json(self):
        return self.data


class Session:
    def __init__(self, responses):
        self.responses = list(responses)
        self.calls = []

    def post(self, url, json=None, headers=None, timeout=None):
        self.calls.append((url, json, headers))
        return Resp(self.responses.pop(0))


TOKEN = {"token": "T", "token_type": "bearer", "return_code": 0}


def test_numbers():
    assert to_number("+600") == 600
    assert to_number("-1,200") == -1200
    assert to_price("-70100") == 70100
    assert to_number("") == 0


def test_daily_bars_uses_mock_domain_and_sorts():
    session = Session([TOKEN, {"return_code": 0, "stk_dt_pole_chart_qry": [
        {"dt": "20261210", "cur_prc": "-71000", "open_pric": "70000", "high_pric": "72000", "low_pric": "69000", "trde_qty": "10"},
        {"dt": "20261209", "cur_prc": "70000", "open_pric": "69000", "high_pric": "70500", "low_pric": "68000", "trde_qty": "5"},
    ]}])
    client = KiwoomClient("k", "s", mock=True, session=session)
    bars = client.daily_bars("005930")
    assert [b.day for b in bars] == ["20261209", "20261210"]
    assert bars[-1].close == 71000
    url, body, headers = session.calls[1]
    assert url == "https://mockapi.kiwoom.com/api/dostk/chart"
    assert headers["api-id"] == "ka10081" and headers["authorization"] == "Bearer T"
    assert body["stk_cd"] == "005930"


def test_foreign_flows_latest_first():
    session = Session([TOKEN, {"return_code": 0, "stk_frgnr": [
        {"dt": "20261209", "close_pric": "70000", "chg_qty": "500", "wght": "+50.1"},
        {"dt": "20261210", "close_pric": "71000", "chg_qty": "-300", "wght": "+50.0"},
    ]}])
    flows = KiwoomClient("k", "s", session=session).foreign_flows("005930")
    assert flows[0].day == "20261210" and flows[0].net_qty == -300


def test_error_code_raises():
    session = Session([TOKEN, {"return_code": 3, "return_msg": "오류"}])
    with pytest.raises(KiwoomError):
        KiwoomClient("k", "s", session=session).foreign_flows("005930")


def test_requires_keys():
    with pytest.raises(KiwoomError):
        KiwoomClient("", "")
