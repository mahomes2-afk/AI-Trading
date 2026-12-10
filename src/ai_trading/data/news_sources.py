"""뉴스·공시 분석팀이 쓰는 '공신력 있는 언론사' 목록.

이 목록에 있는 언론사 기사만 분석에 씁니다. 블로그, 카페, 커뮤니티, 유튜브 글은 제외해요.
목록은 자유롭게 고칠 수 있어요.
"""
from __future__ import annotations

from urllib.parse import urlparse

TRUSTED_NEWS_DOMAINS: dict[str, str] = {
    "yna.co.kr": "연합뉴스",
    "yonhapnewstv.co.kr": "연합뉴스TV",
    "hankyung.com": "한국경제",
    "mk.co.kr": "매일경제",
    "sedaily.com": "서울경제",
    "edaily.co.kr": "이데일리",
    "mt.co.kr": "머니투데이",
    "fnnews.com": "파이낸셜뉴스",
    "asiae.co.kr": "아시아경제",
    "heraldcorp.com": "헤럴드경제",
    "news1.kr": "뉴스1",
    "newsis.com": "뉴시스",
    "chosun.com": "조선일보",
    "joongang.co.kr": "중앙일보",
    "donga.com": "동아일보",
    "hani.co.kr": "한겨레",
    "khan.co.kr": "경향신문",
    "etnews.com": "전자신문",
    "thebell.co.kr": "더벨",
    "kbs.co.kr": "KBS",
    "imbc.com": "MBC",
    "sbs.co.kr": "SBS",
}

BLOCKED_HOST_HINTS = ("blog", "cafe", "tistory", "post.naver", "youtube", "brunch", "dcinside", "fmkorea")


def source_name(url: str) -> str | None:
    """믿을 수 있는 언론사 기사면 언론사 이름을, 아니면 None 을 돌려줘요."""
    host = (urlparse(url).hostname or "").lower()
    if any(hint in host for hint in BLOCKED_HOST_HINTS):
        return None
    for domain, name in TRUSTED_NEWS_DOMAINS.items():
        if host == domain or host.endswith("." + domain):
            return name
    return None


def is_trusted(url: str) -> bool:
    return source_name(url) is not None
