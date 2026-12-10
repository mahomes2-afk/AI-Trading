"""뉴스·공시 분석팀: 공시 + 신뢰 언론사 뉴스만으로 호재·악재와 다가올 이벤트를 정리해요."""
from __future__ import annotations

from ..data.dart import disclosure_url
from ..data.news_sources import TRUSTED_NEWS_DOMAINS
from ..llm import LLM

RESEARCH_SYSTEM = (
    "당신은 한국 주식 뉴스·공시 분석가입니다. 검색은 허용된 언론사 사이트에서만 하고, "
    "블로그·카페·커뮤니티·추측성 글은 근거로 쓰지 않습니다. 확인되지 않은 내용은 쓰지 마세요. "
    "각 사실 옆에 언론사 이름과 날짜를 적으세요."
)

SUMMARY_SYSTEM = (
    "당신은 뉴스·공시 분석 결과를 정해진 양식으로 정리하는 담당자입니다. "
    "주어진 자료에 있는 내용만 쓰고, 자료에 없는 사실이나 날짜는 만들지 마세요."
)

NEWS_SCHEMA = {
    "type": "object",
    "properties": {
        "summary": {"type": "string", "description": "2~3문장 요약"},
        "positives": {"type": "array", "items": {"type": "string"}},
        "negatives": {"type": "array", "items": {"type": "string"}},
        "events": {
            "type": "array",
            "description": "앞으로 다가올, 주가 변동성을 키울 수 있는 일정",
            "items": {
                "type": "object",
                "properties": {
                    "date": {"type": "string", "description": "YYYY-MM-DD, 모르면 '미정'"},
                    "event": {"type": "string"},
                    "impact": {"type": "string", "description": "예상 영향 한 문장"},
                    "source": {"type": "string", "description": "언론사 이름 또는 DART"},
                },
                "required": ["date", "event", "impact", "source"],
                "additionalProperties": False,
            },
        },
    },
    "required": ["summary", "positives", "negatives", "events"],
    "additionalProperties": False,
}


class NewsTeam:
    def __init__(self, llm: LLM):
        self.llm = llm

    def analyze(self, name: str, stock_code: str, disclosures: list[dict], today: str) -> dict:
        disclosure_lines = "\n".join(
            f"- {d.get('rcept_dt')} {str(d.get('report_nm', '')).strip()} ({disclosure_url(d.get('rcept_no', ''))})"
            for d in disclosures[:30]
        ) or "- 최근 공시 없음"
        research = self.llm.research(
            RESEARCH_SYSTEM,
            f"오늘은 {today}입니다. {name}({stock_code})에 대한 최근 2주 주요 뉴스와, "
            f"앞으로 한 달 안에 예정된 기자회견·실적발표·주주총회·신제품 발표·규제 결정 같은 "
            f"주가를 크게 움직일 수 있는 일정을 찾아 정리해 주세요.",
            allowed_domains=sorted(TRUSTED_NEWS_DOMAINS),
        )
        return self.llm.ask_json(
            SUMMARY_SYSTEM,
            f"종목: {name}({stock_code})\n오늘: {today}\n\n[DART 공시]\n{disclosure_lines}\n\n"
            f"[신뢰 언론사 뉴스 조사]\n{research}\n\n위 자료만으로 호재, 악재, 다가올 이벤트를 정리하세요.",
            NEWS_SCHEMA,
        )
