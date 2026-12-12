"""설정값(API 키 등)을 .env 파일에서 읽어옵니다."""
from __future__ import annotations

import os
from dataclasses import dataclass

from dotenv import load_dotenv


@dataclass(frozen=True)
class Settings:
    dart_api_key: str
    anthropic_api_key: str
    kiwoom_app_key: str
    kiwoom_app_secret: str
    kiwoom_mode: str  # "mock"(모의투자) 또는 "real"(실전)
    kiwoom_account_no: str

    @property
    def is_mock(self) -> bool:
        return self.kiwoom_mode != "real"


def load_settings() -> Settings:
    load_dotenv()
    mode = os.getenv("KIWOOM_MODE", "mock").strip().lower() or "mock"
    if mode not in ("mock", "real"):
        raise ValueError(f"KIWOOM_MODE 는 mock 또는 real 이어야 합니다: {mode!r}")
    return Settings(
        dart_api_key=os.getenv("DART_API_KEY", "").strip(),
        anthropic_api_key=os.getenv("ANTHROPIC_API_KEY", "").strip(),
        kiwoom_app_key=os.getenv("KIWOOM_APP_KEY", "").strip(),
        kiwoom_app_secret=(os.getenv("KIWOOM_SECRET_KEY") or os.getenv("KIWOOM_APP_SECRET", "")).strip(),
        kiwoom_mode=mode,
        kiwoom_account_no=os.getenv("KIWOOM_ACCOUNT_NO", "").strip(),
    )
