from datetime import date

from ai_trading.analysis import HIGH_VOL
from ai_trading.data.kiwoom import DailyBar, ForeignFlow
from ai_trading.pipeline import MorningPipeline
from ai_trading.teams.earnings import parse_financials
from ai_trading.teams.screener import WatchItem, build_snapshot, describe_flow


class FakeLLM:
    def __init__(self, score=8):
        self.score = score
        self.prompts = []

    def research(self, system, prompt, allowed_domains):
        assert "yna.co.kr" in allowed_domains and not any("blog" in d for d in allowed_domains)
        return "연합뉴스 2026-12-09: 신제품 발표 예정"

    def ask_json(self, system, prompt, schema):
        self.prompts.append((system, prompt))
        props = schema["properties"]
        if "events" in props:
            return {"summary": "좋음", "positives": ["수출 증가"], "negatives": [],
                    "events": [{"date": "2026-12-20", "event": "신제품 발표", "impact": "변동성 확대", "source": "연합뉴스"}]}
        if "counterarguments" in props:
            return {"counterarguments": ["밸류에이션 부담"], "red_flags": [], "ideas": ["분할 매수"], "severity": "보통"}
        return {"score": self.score, "recommend": True, "reasons": ["꾸준한 이익"], "risks": [],
                "one_line": "장기 보유 적합", "risk_response": "분할 매수로 대응"}


class FakeDart:
    def key_financials(self, corp_code, year, report_code):
        return [
            {"fs_div": "CFS", "account_nm": "매출액", "thstrm_amount": "1,000,000,000,000"},
            {"fs_div": "CFS", "account_nm": "당기순이익", "thstrm_amount": "150,000,000,000"},
            {"fs_div": "CFS", "account_nm": "자본총계", "thstrm_amount": "1,000,000,000,000"},
            {"fs_div": "CFS", "account_nm": "부채총계", "thstrm_amount": "500,000,000,000"},
        ]

    def disclosures(self, corp_code, days=30, end=None):
        return [{"rcept_dt": "20261201", "report_nm": "분기보고서", "rcept_no": "1"}]


class FakeKiwoom:
    def daily_bars(self, code):
        return [DailyBar(f"2026{11 if i < 10 else 12}{i:02d}", 0, 0, 0, 100 if i % 2 else 110, 0) for i in range(25)]

    def foreign_flows(self, code):
        return [ForeignFlow("20261210", 110, -300, 50), ForeignFlow("20261209", 100, 500, 50)]


def test_parse_financials_roe_and_debt():
    f = parse_financials(FakeDart().key_financials("x", 2025, "11011"), 2025)
    assert round(f.roe_pct) == 15 and round(f.debt_ratio_pct) == 50


def test_snapshot_compares_days():
    snap = build_snapshot(FakeKiwoom().daily_bars("x"), FakeKiwoom().foreign_flows("x"))
    assert snap.category == HIGH_VOL
    assert snap.foreign_last == -300 and snap.foreign_prev == 500
    assert "순매도 300주" in snap.to_text() and "순매수 500주" in snap.to_text()
    assert describe_flow(0) == "변동 없음"


def test_pipeline_end_to_end_with_fakes():
    llm = FakeLLM()
    pipe = MorningPipeline(FakeDart(), llm, FakeKiwoom(), corp_codes={"005930": "00126380"})
    report = pipe.run([WatchItem("005930", "삼성전자"), WatchItem("999999", "없는회사")], today=date(2026, 12, 11))
    assert "## 1. 이벤트 알림" in report and "신제품 발표" in report
    assert f"### {HIGH_VOL}" in report and "삼성전자(005930) · 운용부 점수 8/10" in report
    assert "밸류에이션 부담" in report  # 리스크팀 반박이 보여요
    assert "없는회사: 분석 실패" in report
    # 운용부가 리스크팀 반박을 받아서 판단했는지
    assert any("[리스크팀 반박]" in p for _, p in llm.prompts)


def test_low_score_not_recommended():
    pipe = MorningPipeline(FakeDart(), FakeLLM(score=5), None, corp_codes={"005930": "00126380"})
    report = pipe.run([WatchItem("005930", "삼성전자")], today=date(2026, 12, 11))
    assert "운용부가 최종 추천한 종목이 없어요." in report
    assert "삼성전자: 점수 5/10" in report
