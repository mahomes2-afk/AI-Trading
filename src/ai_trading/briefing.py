"""아침 브리핑 리포트(마크다운)를 만들어요. 구성은 docs/morning_briefing.md 참고."""
from __future__ import annotations

from dataclasses import dataclass, field

from .analysis import HIGH_VOL, NORMAL
from .teams.screener import MarketSnapshot, WatchItem


@dataclass
class StockResult:
    item: WatchItem
    snapshot: MarketSnapshot
    earnings_text: str
    news: dict = field(default_factory=dict)
    risk: dict = field(default_factory=dict)
    verdict: dict = field(default_factory=dict)
    error: str | None = None


def _bullets(items: list[str]) -> str:
    return "\n".join(f"  - {x}" for x in items) or "  - 없음"


def render(today: str, results: list[StockResult]) -> str:
    out = [f"# 아침 브리핑 {today}", "", "> 참고용 분석이며 자동 주문은 하지 않아요. 매매는 직접 결정하세요.", ""]

    out += ["## 1. 이벤트 알림", ""]
    events = [(e, r.item) for r in results for e in r.news.get("events", [])]
    events.sort(key=lambda pair: pair[0].get("date", "미정"))
    if events:
        out += ["| 날짜 | 종목 | 이벤트 | 예상 영향 | 출처 |", "|---|---|---|---|---|"]
        for e, item in events:
            out.append(f"| {e.get('date')} | {item.name} | {e.get('event')} | {e.get('impact')} | {e.get('source')} |")
    else:
        out.append("다가올 주요 이벤트가 확인되지 않았어요.")
    out.append("")

    out += ["## 2. 전날 비교", ""]
    for r in results:
        out.append(f"- **{r.item.name}({r.item.stock_code})**: {r.snapshot.to_text()}")
    out.append("")

    out += ["## 3. 오늘의 추천", ""]
    for category in (HIGH_VOL, NORMAL):
        out += [f"### {category}", ""]
        picks = [r for r in results if r.snapshot.category == category and r.verdict.get("recommend")]
        if not picks:
            out += ["운용부가 최종 추천한 종목이 없어요.", ""]
        for r in sorted(picks, key=lambda x: -x.verdict.get("score", 0)):
            v = r.verdict
            out += [
                f"#### {r.item.name}({r.item.stock_code}) · 운용부 점수 {v.get('score')}/10",
                f"**결론:** {v.get('one_line', '')}",
                "- 추천 이유:", _bullets(v.get("reasons", [])),
                "- 리스크팀 반박:", _bullets(r.risk.get("counterarguments", [])),
                "- 리스크팀 아이디어:", _bullets(r.risk.get("ideas", [])),
                f"- 운용부의 답: {v.get('risk_response', '')}",
                "",
            ]

    out += ["## 4. 추천에서 빠진 종목", ""]
    for r in results:
        if r.error:
            out.append(f"- {r.item.name}: 분석 실패 ({r.error})")
        elif not r.verdict.get("recommend"):
            reason = r.verdict.get("one_line") or "; ".join(r.risk.get("red_flags", [])[:2])
            out.append(f"- {r.item.name}: 점수 {r.verdict.get('score', '-')}/10. {reason}")
    out.append("")
    return "\n".join(out)
