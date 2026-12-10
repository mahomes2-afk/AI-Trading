from ai_trading.data.news_sources import is_trusted, source_name


def test_trusted_outlets():
    assert source_name("https://www.yna.co.kr/view/AKR2026") == "연합뉴스"
    assert is_trusted("https://www.hankyung.com/article/2026")


def test_blogs_and_unknown_rejected():
    assert not is_trusted("https://blog.naver.com/someone/123")
    assert not is_trusted("https://someone.tistory.com/1")
    assert not is_trusted("https://example.com/news")
    assert not is_trusted("https://fakehankyung.com/a")
