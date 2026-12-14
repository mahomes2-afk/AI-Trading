# day-trader-skill 스크립트 (읽기 전용)

출처: https://github.com/Jakeschincariol/day-trader-skill (MIT, LICENSE 참고), 커밋 3d0f4ef6986f4984b7c6bd46f7ff4f87744c3abd 를 검토한 뒤 그대로 복사했어요.

- scan.py (trader-scanner): 장 마감 기준 차트 조건 스캔
- news.py (trader-news): 야후 뉴스·급변동 확인 (`--no-sec` 로 SEC 없이)
- ptr.py (trader-pelosi): 미 하원의원 주식 거래 신고 목록
- facts.py (trader-analyst): SEC 재무 숫자. SEC는 연락처가 든 User-Agent가 필요해서, 사용자가 직접 `SEC_USER_AGENT` 환경 변수를 넣었을 때만 써요.

주문을 넣는 trader-broker 는 넣지 않았어요. `scripts/us_market.py` 가 이 스크립트들을 실행해 `web/data/us_latest.json` 을 만들어요.
