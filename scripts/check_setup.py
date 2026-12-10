"""설정이 잘 되었는지 확인하는 스크립트.

사용법:  python scripts/check_setup.py
DART 키가 있으면 삼성전자(00126380)의 최근 공시 5건과 작년 실적을 보여줍니다.
"""
import sys
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from ai_trading.config import load_settings  # noqa: E402
from ai_trading.data.dart import DartClient, disclosure_url  # noqa: E402
from ai_trading.teams import TEAMS  # noqa: E402

SAMSUNG = "00126380"


def main() -> int:
    print("AI 팀 구성:")
    for team in TEAMS:
        print(f"  [{team.stage}단계] {team.name}: {team.role}")

    settings = load_settings()
    print(f"\n키움 모드: {'모의투자' if settings.is_mock else '실전'}")
    if not settings.dart_api_key:
        print("DART_API_KEY 가 없어서 공시 확인은 건너뜁니다. .env 파일에 넣어 주세요.")
        return 0

    dart = DartClient(settings.dart_api_key)
    print("\n삼성전자 최근 공시:")
    for item in dart.disclosures(SAMSUNG, days=30)[:5]:
        print(f"  {item['rcept_dt']} {item['report_nm'].strip()}  {disclosure_url(item['rcept_no'])}")

    year = date.today().year - 1
    print(f"\n삼성전자 {year}년 주요 실적(연결):")
    for row in dart.key_financials(SAMSUNG, year):
        if row.get("fs_div") == "CFS" and row.get("account_nm") in ("매출액", "영업이익", "당기순이익"):
            print(f"  {row['account_nm']}: {row['thstrm_amount']} 원")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
