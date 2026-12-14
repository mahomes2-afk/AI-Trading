# 키움 REST API 명세와 사용 지도

`kiwoom-rest-api-spec.json`은 키움 REST API 홈페이지에서 받은 공식 명세예요(API 416개, 국내 주식 + 미국 주식 + 실시간 웹소켓). 코드는 이 파일을 기준으로 만들어요. 2026-12-14에 다시 읽고 정리했어요.

## 기본 규칙
- 실전 `https://api.kiwoom.com`, 모의투자 `https://mockapi.kiwoom.com`. 실전·모의 키는 따로예요(섞으면 오류 8030/8031).
- 모든 요청은 `POST` + JSON 본문. 헤더: `api-id`(예: ka10081), `authorization: Bearer <토큰>`, 다음 페이지가 있으면 응답 헤더의 `cont-yn=Y`, `next-key` 를 그대로 다시 보내요.
- 토큰: `au10001` (`POST /oauth2/token`, 본문 grant_type=client_credentials, appkey, secretkey). 응답의 `expires_dt` 까지 재사용해요. 폐기는 `au10002`.
- **IP 제한**: 토큰을 받은 IP와 요청 IP가 다르면 8010 오류. 키움 홈페이지에 등록한 IP에서만 써야 해요. 클라우드는 IP가 바뀔 수 있어서 사용자 PC에서 돌리는 게 안전해요.
- 호출 제한: 대부분 초당 5회, 차트는 초당 3회(피크타임 더 낮음). 초과하면 1700/1701/1702 오류.
- 자주 보는 오류: 8001/8002 키 검증 실패, 8005 토큰 무효, 8010 IP 불일치, 1511 필수값 누락, 1902 종목코드 없음.
- 종목코드: KRX `005930`, NXT `005930_NX`, 통합 `005930_AL`.

## 우리 팀별로 쓸 API (주문 API는 쓰지 않아요)
| 팀 / 용도 | API | 주소 |
|---|---|---|
| 차트 분석팀: 일봉(5일선·200일선) | ka10081 주식일봉차트 (base_dt, upd_stkpc_tp=1 수정주가) | /api/dostk/chart |
| 차트: 주봉·월봉 | ka10082, ka10083 | /api/dostk/chart |
| 실적팀: PER·PBR·ROE·EPS·BPS·시총·250일 고저 | ka10001 주식기본정보 | /api/dostk/stkinfo |
| 종목 찾기: 외국인 종목별 매매 | ka10008 주식외국인종목별매매동향 | /api/dostk/frgnistt |
| 종목 찾기: 외국인·기관 연속 매매 | ka10131 기관외국인연속매매현황 | /api/dostk/frgnistt |
| 종목 찾기: 종목별 개인·외국인·기관 순매수 | ka10059 종목별투자자기관별 (dt, amt_qty_tp, trde_tp=0 순매수) | /api/dostk/stkinfo |
| 아침 브리핑: 외국인·기관 순매수/순매도 상위 | ka90009 외국인기관매매상위 | /api/dostk/rkinfo |
| 아침 브리핑: 외인 연속 순매수/순매도 상위 (D-1~D-3) | ka10035 외인연속순매매상위 | /api/dostk/rkinfo |
| 단타: 전일대비 등락률 상위 | ka10027 | /api/dostk/rkinfo |
| 단타: 거래대금 상위, 거래량 급증 | ka10032, ka10023 | /api/dostk/rkinfo |
| 단타: 상하한가, 가격 급등락, 신고저가 | ka10017, ka10019, ka10016 | /api/dostk/stkinfo |
| 장 마감 뒤 투자자별 매매 | ka10066 | /api/dostk/mrkcond |
| 프로그램 매매 | ka90003, ka90010 | /api/dostk/stkinfo, /mrkcond |
| 테마팀 | ka90001 테마그룹, ka90002 테마구성종목 | /api/dostk/thme |
| 뉴스팀(보조) | ka07020 뉴스 리스트, ka07021 상세 | /api/dostk/news |
| 내 계좌 현황(조회만) | kt00018 계좌평가잔고, kt00004 계좌평가현황, ka01690 일별잔고수익률 | /api/dostk/acnt |
| 종가매매 추천(오후 3시) | ka10027/ka10023/ka10063 장중 투자자별 | rkinfo, mrkcond |

## 미국장 탭에 쓸 수 있는 API
| 용도 | API |
|---|---|
| 일봉 | usa06012 미국주식 일 차트 (stex_tp: ND 나스닥, NY 뉴욕, NA 아멕스) |
| 현재가·52주 고저·전일 고저 | usa20100 |
| 전일대비 등락률 상위, 거래대금 상위 | usa20910, usa20540 |
| 갭 상승/하락, 신고가/신저가 | usa24140, usa24100 |
| 리서치 | usa24300 |
| 환율 | ust31301 (조회만) |

## 쓰지 않는 것
- 주문(kt10000 등 `/api/dostk/ordr`, `/api/us/ordr`, 신용주문, 환전 신청 ust31302): 자동 주문은 하지 않아요.
- 키와 계좌번호는 저장소·메시지·로그에 남기지 않아요. 로컬 `.env` 또는 환경 변수에만 둬요.
