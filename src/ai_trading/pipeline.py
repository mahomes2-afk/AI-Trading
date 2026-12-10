"""팀들을 순서대로 돌려 아침 브리핑을 만들어요.

종목 찾기(시세·외국인) → 실적 → 뉴스·공시 → 리스크팀 반박 → 운용부 최종 결정 → 브리핑
"""
from __future__ import annotations

import json
from datetime import date
from pathlib import Path

from .analysis import NORMAL
from .briefing import StockResult, render
from .data.dart import DartClient
from .data.kiwoom import KiwoomClient
from .llm import LLM
from .teams.buffett import OperationsDesk
from .teams.earnings import EarningsTeam
from .teams.news import NewsTeam
from .teams.risk import RiskTeam
from .teams.screener import MarketSnapshot, WatchItem, build_snapshot

CACHE_DIR = Path(__file__).resolve().parents[2] / "data_cache"


def corp_code_map(dart: DartClient, cache_dir: Path = CACHE_DIR) -> dict[str, str]:
    """종목코드 → DART 고유번호. 하루에 한 번만 새로 받아요."""
    cache_dir.mkdir(exist_ok=True)
    path = cache_dir / f"corp_codes_{date.today():%Y%m%d}.json"
    if path.exists():
        return json.loads(path.read_text(encoding="utf-8"))
    mapping = {c.stock_code: c.corp_code for c in dart.listed_companies()}
    path.write_text(json.dumps(mapping), encoding="utf-8")
    return mapping


class MorningPipeline:
    def __init__(self, dart: DartClient, llm: LLM, kiwoom: KiwoomClient | None = None,
                 corp_codes: dict[str, str] | None = None):
        self.dart = dart
        self.kiwoom = kiwoom
        self.corp_codes = corp_codes
        self.earnings = EarningsTeam(dart)
        self.news = NewsTeam(llm)
        self.risk = RiskTeam(llm)
        self.desk = OperationsDesk(llm)

    def _snapshot(self, code: str) -> MarketSnapshot:
        if not self.kiwoom:
            return MarketSnapshot(category=NORMAL)
        return build_snapshot(self.kiwoom.daily_bars(code), self.kiwoom.foreign_flows(code))

    def analyze(self, item: WatchItem, today: date) -> StockResult:
        if self.corp_codes is None:
            self.corp_codes = corp_code_map(self.dart)
        result = StockResult(item=item, snapshot=MarketSnapshot(category=NORMAL), earnings_text="")
        try:
            result.snapshot = self._snapshot(item.stock_code)
            corp_code = self.corp_codes.get(item.stock_code)
            if not corp_code:
                raise ValueError("DART 에서 회사를 찾지 못했어요")
            result.earnings_text = self.earnings.analyze(corp_code, latest_year=today.year - 1).to_text()
            disclosures = self.dart.disclosures(corp_code, days=30, end=today)
            result.news = self.news.analyze(item.name, item.stock_code, disclosures, today.isoformat())
            result.risk = self.risk.challenge(item.name, item.stock_code, result.snapshot.category,
                                              result.earnings_text, result.news, result.snapshot.to_text())
            result.verdict = self.desk.judge(item.name, item.stock_code, result.earnings_text,
                                             result.news, result.risk)
        except Exception as exc:  # 한 종목이 실패해도 나머지는 계속
            result.error = str(exc)
        return result

    def run(self, items: list[WatchItem], today: date | None = None) -> str:
        today = today or date.today()
        results = [self.analyze(item, today) for item in items]
        return render(today.isoformat(), results)
