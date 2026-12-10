"""AI 팀 구성표. 팀마다 맡은 일, 쓰는 데이터, 만드는 단계를 적어 둡니다.

실제 AI 로직은 2단계부터 각 팀 파일에 하나씩 채워 넣습니다.
"""
from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class Team:
    key: str
    name: str
    role: str
    inputs: tuple[str, ...]
    stage: int  # 계획상 몇 단계에서 만드는지


TEAMS: tuple[Team, ...] = (
    Team(
        "news",
        "뉴스·공시 분석팀",
        "최근 공시와 공신력 있는 언론사 기사만 읽고 호재·악재를 요약해요. 블로그·카페·커뮤니티 글은 쓰지 않아요.",
        ("DART 공시", "신뢰 언론사 뉴스"),
        2,
    ),
    Team("earnings", "실적팀", "매출·이익·부채 추세로 회사의 체력을 평가해요.", ("DART 재무제표",), 2),
    Team(
        "screener",
        "종목 찾기 팀",
        "조건에 맞는 후보 종목을 추리고, 매일 아침 브리핑에서 전날 종가와 외국인 순매수·순매도를 그 전날과 비교해요.",
        ("상장사 목록", "재무 지표", "전일 종가", "외국인 순매매"),
        2,
    ),
    Team("buffett", "워렌 버핏 원칙 AI", "버핏의 투자 원칙으로 후보를 최종 심사하고 추천해요.", ("다른 팀의 결과",), 2),
    Team("risk", "리스크 검토팀", "추천 종목의 위험 요소를 점검하고 걸러내요.", ("다른 팀의 결과", "시세"), 3),
    Team("budget", "예산팀", "투자금을 종목별로 얼마씩 나눌지 정해요.", ("추천 결과", "계좌 잔고"), 3),
    Team("alert", "알림팀", "매일 추천 리포트를 메신저로 보내요.", ("추천 결과",), 3),
    Team(
        "chart",
        "차트 분석팀(트레이딩뷰 AI)",
        "5일 이동평균선(종가 기준), 200일 이동평균선, 자동 추세선으로 단기 매매 신호를 찾아요.",
        ("일봉 차트",),
        4,
    ),
    Team("short_term", "단기매매팀", "짧은 기간의 가격 흐름으로 매매 시점을 판단해요.", ("실시간 시세",), 4),
    Team("tax", "세금팀", "매매에 따른 세금과 수수료를 계산해요.", ("체결 내역",), 4),
)


def get_team(key: str) -> Team:
    for team in TEAMS:
        if team.key == key:
            return team
    raise KeyError(f"없는 팀이에요: {key}")
