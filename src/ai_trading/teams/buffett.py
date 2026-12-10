"""운용부(워렌 버핏 원칙 AI): 모든 팀의 결과와 리스크팀의 반박까지 읽고 최종 결정을 내려요.

기준은 docs/buffett_principles.md 예요. 결정은 참고용이며 자동 주문은 하지 않아요.
"""
from __future__ import annotations

from pathlib import Path

from ..llm import LLM

PRINCIPLES_PATH = Path(__file__).resolve().parents[3] / "docs" / "buffett_principles.md"

VERDICT_SCHEMA = {
    "type": "object",
    "properties": {
        "score": {"type": "integer", "description": "1(매우 부적합)~10(매우 적합)"},
        "recommend": {"type": "boolean"},
        "reasons": {"type": "array", "items": {"type": "string"}},
        "risks": {"type": "array", "items": {"type": "string"}},
        "one_line": {"type": "string", "description": "한 줄 결론"},
        "risk_response": {"type": "string", "description": "리스크팀 반박에 대한 운용부의 답"},
    },
    "required": ["score", "recommend", "reasons", "risks", "one_line", "risk_response"],
    "additionalProperties": False,
}


def load_principles() -> str:
    return PRINCIPLES_PATH.read_text(encoding="utf-8")


class OperationsDesk:
    def __init__(self, llm: LLM, principles: str | None = None):
        self.llm = llm
        self.principles = principles or load_principles()

    def judge(self, name: str, stock_code: str, earnings_text: str, news: dict, risk: dict | None = None) -> dict:
        system = (
            "당신은 투자위원회의 운용부로, 워렌 버핏의 투자 원칙에 따라 최종 결정을 내립니다. 리스크팀의 반박을 반드시 검토하고 받아들일지 답하세요. 아래 원칙을 기준으로, "
            "주어진 자료에 근거해서만 판단하세요. 자료가 부족하면 그 점을 위험 요소에 적고 점수를 낮추세요. "
            "이것은 참고용 의견이며 매수 지시가 아닙니다.\n\n" + self.principles
        )
        news_text = (
            f"요약: {news.get('summary', '')}\n호재: {'; '.join(news.get('positives', []))}\n"
            f"악재: {'; '.join(news.get('negatives', []))}"
        )
        risk = risk or {}
        risk_text = (
            f"반박: {'; '.join(risk.get('counterarguments', []))}\n위험 신호: {'; '.join(risk.get('red_flags', []))}\n"
            f"대안 아이디어: {'; '.join(risk.get('ideas', []))}\n심각도: {risk.get('severity', '-')}"
        )
        verdict = self.llm.ask_json(
            system,
            f"종목: {name}({stock_code})\n\n[실적팀 자료]\n{earnings_text}\n\n[뉴스·공시팀 자료]\n{news_text}\n\n"
            f"[리스크팀 반박]\n{risk_text}\n\n"
            "버핏 원칙 8가지에 비추어 심사하고 1~10점으로 평가하세요. 7점 이상만 recommend=true 로 하세요.",
            VERDICT_SCHEMA,
        )
        verdict["score"] = max(1, min(10, int(verdict.get("score", 1))))
        verdict["recommend"] = bool(verdict.get("recommend")) and verdict["score"] >= 7
        return verdict


# 예전 이름 호환
BuffettJudge = OperationsDesk
