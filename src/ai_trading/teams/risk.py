"""리스크 검토팀: 종목 찾기 팀이 올린 후보를 일부러 반박하고, 더 나은 아이디어를 내요.

'악마의 변호인' 역할이에요. 운용부는 이 반박까지 읽고 최종 결정을 내립니다.
"""
from __future__ import annotations

from ..llm import LLM

RISK_SYSTEM = (
    "당신은 투자위원회의 리스크 검토팀입니다. 역할은 추천된 종목에 대해 가장 강한 반대 논리를 내는 것입니다. "
    "추천 이유를 그대로 받아들이지 말고, 주어진 자료에 근거해 허점, 과대평가, 놓친 위험을 찾으세요. "
    "반박만 하지 말고, 위험을 줄일 방법이나 더 나은 대안 아이디어(분할 매수, 진입 조건, 비교할 다른 업종 등)도 내세요. "
    "자료에 없는 사실은 만들지 마세요."
)

RISK_SCHEMA = {
    "type": "object",
    "properties": {
        "counterarguments": {"type": "array", "items": {"type": "string"}, "description": "추천에 대한 반박"},
        "red_flags": {"type": "array", "items": {"type": "string"}, "description": "치명적일 수 있는 위험 신호"},
        "ideas": {"type": "array", "items": {"type": "string"}, "description": "위험을 줄이거나 더 나은 대안 아이디어"},
        "severity": {"type": "string", "enum": ["낮음", "보통", "높음"]},
    },
    "required": ["counterarguments", "red_flags", "ideas", "severity"],
    "additionalProperties": False,
}


class RiskTeam:
    def __init__(self, llm: LLM):
        self.llm = llm

    def challenge(self, name: str, stock_code: str, category: str, earnings_text: str, news: dict,
                  market_text: str) -> dict:
        prompt = (
            f"추천 후보: {name}({stock_code}) / 카테고리: {category}\n\n"
            f"[실적]\n{earnings_text}\n\n[시세·외국인 동향]\n{market_text}\n\n"
            f"[뉴스·공시 요약]\n{news.get('summary', '')}\n호재: {'; '.join(news.get('positives', []))}\n"
            f"악재: {'; '.join(news.get('negatives', []))}\n"
            f"다가올 이벤트: {'; '.join(e.get('event', '') for e in news.get('events', []))}\n\n"
            "이 종목을 추천하면 안 되는 이유를 최대한 날카롭게 반박하고, 대안 아이디어를 내세요."
        )
        return self.llm.ask_json(RISK_SYSTEM, prompt, RISK_SCHEMA)
