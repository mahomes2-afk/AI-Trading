import io
import zipfile
from datetime import date

import pytest

from ai_trading.data.dart import DartClient, DartError


class FakeResp:
    def __init__(self, json_data=None, content=b""):
        self._json = json_data
        self.content = content

    def raise_for_status(self):
        pass

    def json(self):
        return self._json


class FakeSession:
    def __init__(self, resp):
        self.resp = resp
        self.calls = []

    def get(self, url, params=None, timeout=None):
        self.calls.append((url, params))
        return self.resp


def test_requires_key():
    with pytest.raises(DartError):
        DartClient("")


def test_disclosures_sends_dates_and_key():
    session = FakeSession(FakeResp({"status": "000", "list": [{"report_nm": "분기보고서"}]}))
    client = DartClient("KEY", session=session)
    items = client.disclosures("00126380", days=10, end=date(2026, 12, 10))
    assert items == [{"report_nm": "분기보고서"}]
    url, params = session.calls[0]
    assert url.endswith("/list.json")
    assert params["bgn_de"] == "20261130" and params["end_de"] == "20261210"
    assert params["crtfc_key"] == "KEY"


def test_no_data_returns_empty():
    client = DartClient("KEY", session=FakeSession(FakeResp({"status": "013", "message": "없음"})))
    assert client.key_financials("00126380", 2025) == []


def test_error_status_raises():
    client = DartClient("KEY", session=FakeSession(FakeResp({"status": "010", "message": "등록되지 않은 키"})))
    with pytest.raises(DartError, match="010"):
        client.disclosures("00126380")


def test_listed_companies_keeps_only_listed():
    xml = (
        "<result><list><corp_code>00126380</corp_code><corp_name>삼성전자</corp_name>"
        "<stock_code>005930</stock_code></list><list><corp_code>99999999</corp_code>"
        "<corp_name>비상장</corp_name><stock_code> </stock_code></list></result>"
    ).encode()
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as zf:
        zf.writestr("CORPCODE.xml", xml)
    client = DartClient("KEY", session=FakeSession(FakeResp(content=buf.getvalue())))
    companies = client.listed_companies()
    assert [c.name for c in companies] == ["삼성전자"]
    assert companies[0].stock_code == "005930"
