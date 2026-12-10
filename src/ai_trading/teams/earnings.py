"""실적팀: DART 재무제표로 회사의 체력을 숫자로 정리해요. (AI 없이 계산)"""
from __future__ import annotations

from dataclasses import dataclass, field

from ..data.dart import DartClient, REPORT_ANNUAL


def _amount(value: str | None) -> float | None:
    if value is None:
        return None
    text = str(value).replace(",", "").strip()
    if text in ("", "-"):
        return None
    try:
        return float(text)
    except ValueError:
        return None


@dataclass
class YearFigures:
    year: int
    revenue: float | None = None
    operating_income: float | None = None
    net_income: float | None = None
    total_liabilities: float | None = None
    total_equity: float | None = None

    @property
    def roe_pct(self) -> float | None:
        if self.net_income is None or not self.total_equity:
            return None
        return self.net_income / self.total_equity * 100

    @property
    def debt_ratio_pct(self) -> float | None:
        if self.total_liabilities is None or not self.total_equity:
            return None
        return self.total_liabilities / self.total_equity * 100

    @property
    def operating_margin_pct(self) -> float | None:
        if self.operating_income is None or not self.revenue:
            return None
        return self.operating_income / self.revenue * 100


ACCOUNT_MAP = {
    "매출액": "revenue",
    "수익(매출액)": "revenue",
    "영업이익": "operating_income",
    "당기순이익": "net_income",
    "당기순이익(손실)": "net_income",
    "부채총계": "total_liabilities",
    "자본총계": "total_equity",
}


def parse_financials(rows: list[dict], year: int) -> YearFigures:
    """DART 주요계정 응답을 연도별 숫자로. 연결재무(CFS)를 우선하고 없으면 개별(OFS)."""
    figures = YearFigures(year=year)
    for preferred in ("OFS", "CFS"):  # CFS 가 나중에 덮어써서 우선돼요
        for row in rows:
            if row.get("fs_div") != preferred:
                continue
            attr = ACCOUNT_MAP.get((row.get("account_nm") or "").strip())
            value = _amount(row.get("thstrm_amount"))
            if attr and value is not None:
                setattr(figures, attr, value)
    return figures


@dataclass
class EarningsReport:
    years: list[YearFigures] = field(default_factory=list)

    @property
    def profitable_every_year(self) -> bool:
        return bool(self.years) and all((y.net_income or 0) > 0 for y in self.years)

    def to_text(self) -> str:
        lines = []
        for y in self.years:
            def fmt(v, unit=""):
                return "-" if v is None else f"{v:,.1f}{unit}"
            lines.append(
                f"{y.year}년: 매출 {fmt((y.revenue or 0) / 1e8)}억, 영업이익 {fmt((y.operating_income or 0) / 1e8)}억, "
                f"순이익 {fmt((y.net_income or 0) / 1e8)}억, ROE {fmt(y.roe_pct, '%')}, "
                f"부채비율 {fmt(y.debt_ratio_pct, '%')}, 영업이익률 {fmt(y.operating_margin_pct, '%')}"
            )
        return "\n".join(lines) or "재무 데이터 없음"


class EarningsTeam:
    def __init__(self, dart: DartClient):
        self.dart = dart

    def analyze(self, corp_code: str, latest_year: int, years: int = 3) -> EarningsReport:
        report = EarningsReport()
        for year in range(latest_year - years + 1, latest_year + 1):
            rows = self.dart.key_financials(corp_code, year, REPORT_ANNUAL)
            if rows:
                report.years.append(parse_financials(rows, year))
        return report
