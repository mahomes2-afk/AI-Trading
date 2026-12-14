# 평일 저녁 작업 스케줄러가 실행해요: 최신 코드 받기 → 키움 조회 → kiwoom-data 브랜치에 올리기.
# 키는 윈도우 환경 변수에만 있고 이 파일에는 없어요. 주문은 하지 않아요.
$ErrorActionPreference = "Stop"
$repo = Join-Path $env:USERPROFILE "ai-trading"
Set-Location $repo
$log = Join-Path $repo "kiwoom_collect.log"
"=== $(Get-Date -Format s)" | Out-File -Append -Encoding utf8 $log
git fetch origin main kiwoom-data 2>&1 | Out-File -Append -Encoding utf8 $log
git checkout kiwoom-data 2>&1 | Out-File -Append -Encoding utf8 $log
git reset --hard origin/kiwoom-data 2>&1 | Out-File -Append -Encoding utf8 $log
git checkout origin/main -- scripts/kiwoom_collect.py config/watchlist.txt 2>&1 | Out-File -Append -Encoding utf8 $log
python scripts/kiwoom_collect.py 2>&1 | Out-File -Append -Encoding utf8 $log
git add web/data/kiwoom scripts/kiwoom_collect.py config/watchlist.txt
git commit -m "키움 조회 데이터 $(Get-Date -Format yyyy-MM-dd)" 2>&1 | Out-File -Append -Encoding utf8 $log
git push origin kiwoom-data 2>&1 | Out-File -Append -Encoding utf8 $log
