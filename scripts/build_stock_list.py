"""종목 검색용 상장사 목록(web/data/stock_list.json)을 만들어요.

DART 의 고유번호 파일(corpCode.xml)에서 종목코드가 있는 회사만 골라요.
사용법:
    python scripts/build_stock_list.py              # DART_API_KEY 로 내려받기
    python scripts/build_stock_list.py corp.zip     # 이미 받은 파일 쓰기
"""
from __future__ import annotations

import io
import json
import os
import sys
import urllib.request
import xml.etree.ElementTree as ET
import zipfile
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "web" / "data" / "stock_list.json"
MIN_YEAR = "2018"
URL = "https://opendart.fss.or.kr/api/corpCode.xml?crtfc_key={key}"


def load_zip(arg: str | None) -> bytes:
    if arg:
        return Path(arg).read_bytes()
    key = os.environ.get("DART_API_KEY") or (Path.home() / ".dart_api_key").read_text().strip()
    with urllib.request.urlopen(URL.format(key=key), timeout=300) as r:
        return r.read()


def parse(zip_bytes: bytes) -> list[list[str]]:
    with zipfile.ZipFile(io.BytesIO(zip_bytes)) as z:
        xml = z.read(z.namelist()[0])
    rows = {}
    for c in ET.fromstring(xml).iter("list"):
        code = (c.findtext("stock_code") or "").strip()
        name = (c.findtext("corp_name") or "").strip()
        modified = (c.findtext("modify_date") or "0000")[:4]
        # 오래 안 바뀐 회사는 대부분 상장폐지된 곳이라 빼요.
        if len(code) == 6 and name and modified >= MIN_YEAR:
            rows[code] = name
    return sorted(([n, c] for c, n in rows.items()), key=lambda r: r[0])


def main() -> None:
    stocks = parse(load_zip(sys.argv[1] if len(sys.argv) > 1 else None))
    rows = ",\n".join(json.dumps(r, ensure_ascii=False) for r in stocks)
    head = json.dumps({"updated": date.today().isoformat(), "source": "금융감독원 DART"}, ensure_ascii=False)[:-1]
    OUT.write_text(f'{head},"stocks":[\n{rows}\n]}}\n', encoding="utf-8")
    print(f"{len(stocks)}개 종목을 {OUT} 에 저장했어요.")


if __name__ == "__main__":
    main()
