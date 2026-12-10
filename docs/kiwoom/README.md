# 키움 REST API 명세

`kiwoom-rest-api-spec.json`은 키움 REST API 홈페이지에서 받은 공식 명세(API 378개)입니다. 4단계 키움 연동 때 이 파일을 기준으로 코드를 만듭니다.

- 실전 주소: `https://api.kiwoom.com` / 모의투자 주소: `https://mockapi.kiwoom.com`
- 접근토큰 발급: `au10001` (`POST /oauth2/token`)
- 주식기본정보: `ka10001` (`POST /api/dostk/stkinfo`)
- 주식 매수주문: `kt10000` (`POST /api/dostk/ordr`)
- 대부분 초당 5회 호출 제한
