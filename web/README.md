# Road To Omaha 웹사이트

`web/` 폴더가 웹사이트 전체예요. 따로 빌드할 것 없이 파일 그대로 올리면 돼요.

- `index.html`, `style.css`, `app.js`: 화면
- `data/YYYY-MM-DD.json`: 날짜별 브리핑 데이터
- `data/index.json`: 날짜 목록과 최신 날짜 (`latest`)
- `data/stock_list.json`: 종목 검색용 상장사 목록 (DART 고유번호 파일에서 만듦, `scripts/build_stock_list.py`)

## 관심 종목과 뉴스 요약
- 관심 종목 탭에서 검색해 ☆를 누르면 **그 기기(브라우저)에** 저장돼요.
- "AI팀에 분석 요청"을 누르면 GitHub 이슈가 열려요. **Submit new issue**를 누르면 다음 아침 브리핑에서 `config/watchlist.txt`에 추가되고, 그때부터 모든 기기에서 보이고 분석돼요.
- 차트 그림은 네이버 증권의 공개 일봉 차트 이미지를 보여줘요. 크게 보려면 트레이딩뷰 링크를 눌러요.

## 무료로 인터넷에 올리기 (Vercel)

1. https://vercel.com 에 **GitHub 계정으로 가입**해요 (무료 Hobby 요금제).
2. **Add New → Project** 에서 `AI-Trading` 저장소를 고르고 **Import** 해요.
3. 설정 화면에서 **Root Directory** 를 `web` 으로 바꾸고, Framework Preset 은 **Other** 로 둬요.
4. **Deploy** 를 누르면 `https://프로젝트이름.vercel.app` 주소가 생겨요.
5. 이후로는 저장소의 `main` 에 새 브리핑 데이터가 올라올 때마다 사이트가 자동으로 바뀌어요.

나만의 주소(예: mystock.com)는 Vercel 의 **Settings → Domains** 에서 연결할 수 있어요 (주소 구매 비용은 별도).

## 내 컴퓨터에서 미리 보기

```
python -m http.server 8000 --directory web
```
브라우저에서 http://localhost:8000 을 열어요.

> 사이트 주소를 아는 사람은 누구나 볼 수 있어요. 검색엔진에는 안 뜨게 막아 뒀지만(noindex), 계좌번호나 키 같은 개인 정보는 절대 데이터에 넣지 않아요.

## 오늘의 신호 (투자 보고서 탭)
- `python scripts/portfolio_signals.py` 를 돌리면 `data/signals.json` 이 새로 만들어져요. 아침 브리핑 때마다 돌려요.
- 기준: 내재가치 = 정상 EPS × 15. 내재가치의 80% 이하면 매수 구간, 60% 이하면 강한 매수, 130%·160% 이상이면 1/3씩 익절. 실행 타이밍은 차트(종가 5일선 위 2일 연속 + 코스피도 5일선 위 = 매수, 5일선 이탈 = 익절). 반도체 내재가치는 두 방식 평균, 금융주는 PBR 2배 상한.
- 시장 온도: VIX(^VIX)와 하이일드 대리 지표(HYG÷IEF)를 함께 계산해요. "위기"(VIX 40 이상 또는 HYG÷IEF 1년 고점 대비 −6% 이하)면 새 매수를 멈춰요.
- 운용 규칙(생존 규칙, 사고파는 기준, 보유·리밸런싱 계획)은 사이트에 상시 표시하지 않고 `config/portfolio_rules.json` 에 둬요(사이트에 안 올라감). 규칙이 실제로 걸릴 때만 신호·알림으로 보여줘요.
- 시장 온도(홈 화면): 버핏 지수 + VIX + 하이일드 + 거시 4변수(금리 예상: 연방기금 선물=FedWatch와 같은 데이터, 미 10년 국채, 원·달러 환율, WTI 유가)를 합친 0~100 점수(0 공포, 50 적정, 100 과열).
- 생존 규칙 알림(단기 −7% 손절, 월 −15% 중단, 계좌 −10·−20·−30%)은 "내 종목"에 넣은 보유 종목으로 그 기기에서 계산해요.
- 내재가치 재료(EPS, 깎는 비율)는 `config/valuation.json` 에서 실적 발표 뒤마다 고쳐요.
