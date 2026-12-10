# AI-Trading

여러 AI 팀이 국내 주식을 나눠서 분석하고, **워렌 버핏 원칙 AI**가 최종 심사해서 종목을 추천하는 프로그램입니다.
**추천과 분석만** 하고, 자동 주문은 하지 않습니다. 매매는 사용자가 직접 결정해요.

## 진행 계획

| 단계 | 내용 | 상태 |
|---|---|---|
| 1 | 기반 만들기: 프로젝트 뼈대, 팀 구성표, DART 공시·실적 데이터 연결 | 완료 |
| 2 | 핵심 추천팀: 뉴스·공시, 실적, 종목 찾기, 리스크팀(반박), 운용부(최종 결정) → 아침 브리핑 | 진행 중 |
| 3 | 예산, 알림(메신저로 매일 브리핑 받기) | |
| 4 | 키움 REST API 연동(시세·외국인 매매·잔고 조회), 차트 분석, 단기매매 참고, 세금 | |

## AI 팀 구성

팀 목록과 역할은 `src/ai_trading/teams/registry.py`, 버핏 원칙 AI의 심사 기준은 [`docs/buffett_principles.md`](docs/buffett_principles.md), 차트 분석팀 기준은 [`docs/chart_strategy.md`](docs/chart_strategy.md), 아침 브리핑 구성은 [`docs/morning_briefing.md`](docs/morning_briefing.md), 믿을 수 있는 언론사 목록은 `src/ai_trading/data/news_sources.py`에 있어요.

## 내 컴퓨터(Windows)에서 실행하기

1. [Python](https://www.python.org/downloads/) 3.10 이상을 설치합니다. 설치 화면에서 **"Add python.exe to PATH"** 를 꼭 체크하세요.
2. 이 저장소를 내려받은 폴더에서 명령 프롬프트를 열고 아래를 입력합니다.
   ```
   pip install -r requirements.txt
   ```
3. `.env.example` 파일을 복사해서 이름을 `.env` 로 바꾸고, [DART](https://opendart.fss.or.kr)에서 무료로 받은 인증키를 `DART_API_KEY=` 뒤에 붙여 넣습니다.
4. 설정 확인:
   ```
   python scripts/check_setup.py
   ```
   삼성전자의 최근 공시와 작년 실적이 나오면 성공이에요.

> `.env` 파일에는 API 키가 들어가므로 절대 GitHub에 올리거나 다른 사람에게 보내지 마세요. (`.gitignore`로 막아 두었어요.)

## 아침 브리핑 만들기 (2단계)

1. `.env` 에 `DART_API_KEY` 와 `ANTHROPIC_API_KEY` 를 넣어요. 키움 키(`KIWOOM_APP_KEY`, `KIWOOM_APP_SECRET`)가 있으면 전날 종가와 외국인 동향도 들어가요.
2. 관심 종목은 `config/watchlist.txt` 에 "종목코드 종목이름" 형식으로 적어요.
3. 실행:
   ```
   python scripts/morning_briefing.py
   ```
   결과는 `reports/briefing_날짜.md` 에 저장돼요.

팀이 일하는 순서: 종목 찾기(시세·외국인) → 실적 → 뉴스·공시 → **리스크팀이 반박** → **운용부가 최종 결정** → 브리핑

> Claude API 는 사용한 만큼 요금이 나와요(종목 하나에 몇 백 원 수준 예상, 실제 금액은 처음 몇 번 돌려 보고 확인하세요).

## 개발용

```
pip install -r requirements-dev.txt
python -m pytest
```
