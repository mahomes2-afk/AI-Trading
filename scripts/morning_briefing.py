"""아침 브리핑을 만들어 reports/ 폴더에 저장해요.

사용법:  python scripts/morning_briefing.py
필요한 것: .env 의 DART_API_KEY, ANTHROPIC_API_KEY (키움 키는 있으면 시세·외국인 동향까지 포함)
관심 종목은 config/watchlist.txt 에서 고쳐요.
"""
import sys
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))

from ai_trading.config import load_settings  # noqa: E402
from ai_trading.data.dart import DartClient  # noqa: E402
from ai_trading.data.kiwoom import KiwoomClient  # noqa: E402
from ai_trading.llm import ClaudeLLM  # noqa: E402
from ai_trading.pipeline import MorningPipeline  # noqa: E402
from ai_trading.teams.screener import load_watchlist  # noqa: E402


def main() -> int:
    s = load_settings()
    if not s.dart_api_key or not s.anthropic_api_key:
        print(".env 에 DART_API_KEY 와 ANTHROPIC_API_KEY 를 넣어 주세요.")
        return 1
    kiwoom = None
    if s.kiwoom_app_key and s.kiwoom_app_secret:
        kiwoom = KiwoomClient(s.kiwoom_app_key, s.kiwoom_app_secret, mock=s.is_mock)
    else:
        print("키움 키가 없어서 시세·외국인 동향은 빼고 만들어요.")
    pipeline = MorningPipeline(DartClient(s.dart_api_key), ClaudeLLM(s.anthropic_api_key), kiwoom)
    items = load_watchlist(ROOT / "config" / "watchlist.txt")
    print(f"{len(items)}개 종목 분석 중... (종목당 1~3분)")
    report = pipeline.run(items)
    out_dir = ROOT / "reports"
    out_dir.mkdir(exist_ok=True)
    path = out_dir / f"briefing_{date.today():%Y%m%d}.md"
    path.write_text(report, encoding="utf-8")
    print(f"완료: {path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
