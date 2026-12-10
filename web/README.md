# Road To Omaha 웹사이트

`web/` 폴더가 웹사이트 전체예요. 따로 빌드할 것 없이 파일 그대로 올리면 돼요.

- `index.html`, `style.css`, `app.js`: 화면
- `data/YYYY-MM-DD.json`: 날짜별 브리핑 데이터
- `data/index.json`: 날짜 목록과 최신 날짜 (`latest`)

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
