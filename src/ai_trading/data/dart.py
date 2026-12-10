"""금융감독원 DART(전자공시) OpenAPI 클라이언트.

- 공시 목록: 뉴스·공시 분석팀이 사용
- 주요 재무제표: 실적팀이 사용
API 안내: https://opendart.fss.or.kr/guide/main.do
"""
from __future__ import annotations

import io
import xml.etree.ElementTree as ET
import zipfile
from dataclasses import dataclass
from datetime import date, timedelta

import requests

BASE_URL = "https://opendart.fss.or.kr/api"

# 보고서 종류 코드
REPORT_ANNUAL = "11011"  # 사업보고서
REPORT_Q1 = "11013"  # 1분기
REPORT_HALF = "11012"  # 반기
REPORT_Q3 = "11014"  # 3분기

STATUS_OK = "000"
STATUS_NO_DATA = "013"


class DartError(RuntimeError):
    pass


@dataclass(frozen=True)
class Company:
    corp_code: str  # DART 고유번호(8자리)
    name: str
    stock_code: str  # 종목코드(6자리)


class DartClient:
    def __init__(self, api_key: str, session: requests.Session | None = None, timeout: float = 15.0):
        if not api_key:
            raise DartError("DART_API_KEY 가 비어 있어요. .env 파일을 확인하세요.")
        self.api_key = api_key
        self.session = session or requests.Session()
        self.timeout = timeout

    def _get_json(self, path: str, **params) -> dict:
        params["crtfc_key"] = self.api_key
        resp = self.session.get(f"{BASE_URL}/{path}", params=params, timeout=self.timeout)
        resp.raise_for_status()
        data = resp.json()
        status = data.get("status")
        if status == STATUS_NO_DATA:
            return {"list": []}
        if status != STATUS_OK:
            raise DartError(f"DART 오류 {status}: {data.get('message')}")
        return data

    def listed_companies(self) -> list[Company]:
        """상장 회사 목록(종목코드가 있는 회사만)을 가져옵니다."""
        resp = self.session.get(
            f"{BASE_URL}/corpCode.xml", params={"crtfc_key": self.api_key}, timeout=60
        )
        resp.raise_for_status()
        try:
            with zipfile.ZipFile(io.BytesIO(resp.content)) as zf:
                xml_bytes = zf.read(zf.namelist()[0])
        except zipfile.BadZipFile as exc:
            raise DartError(f"회사 목록을 받지 못했어요: {resp.content[:200]!r}") from exc
        root = ET.fromstring(xml_bytes)
        companies = []
        for item in root.iter("list"):
            stock_code = (item.findtext("stock_code") or "").strip()
            if stock_code:
                companies.append(
                    Company(
                        corp_code=(item.findtext("corp_code") or "").strip(),
                        name=(item.findtext("corp_name") or "").strip(),
                        stock_code=stock_code,
                    )
                )
        return companies

    def disclosures(self, corp_code: str, days: int = 30, end: date | None = None) -> list[dict]:
        """최근 공시 목록. 각 항목에 report_nm(제목), rcept_dt(접수일), rcept_no 가 있어요."""
        end = end or date.today()
        begin = end - timedelta(days=days)
        data = self._get_json(
            "list.json",
            corp_code=corp_code,
            bgn_de=begin.strftime("%Y%m%d"),
            end_de=end.strftime("%Y%m%d"),
            page_count=100,
        )
        return data.get("list", [])

    def key_financials(self, corp_code: str, year: int, report_code: str = REPORT_ANNUAL) -> list[dict]:
        """주요 재무제표(매출액, 영업이익, 당기순이익, 자산, 부채, 자본 등)."""
        data = self._get_json(
            "fnlttSinglAcnt.json", corp_code=corp_code, bsns_year=str(year), reprt_code=report_code
        )
        return data.get("list", [])


def disclosure_url(rcept_no: str) -> str:
    return f"https://dart.fss.or.kr/dsaf001/main.do?rcpNo={rcept_no}"
