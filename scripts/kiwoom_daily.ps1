# 평일 저녁 작업 스케줄러가 실행해요: 최신 코드 받기 → 키움 조회 → kiwoom-data 브랜치에 올리기.
# 키는 윈도우 환경 변수에만 있고 이 파일에는 없어요. 주문은 하지 않아요.
#
# 주의: 윈도우 PowerShell 5.1에서 "$ErrorActionPreference = Stop" 상태로 git 출력을 2>&1로 돌리면
# git의 평범한 진행 메시지(stderr)도 오류로 처리돼 스크립트가 바로 멈춰요(12/15·12/16 실패 원인).
# 그래서 Continue로 두고, 각 단계는 종료 코드($LASTEXITCODE)로 성공 여부를 확인해요.
$ErrorActionPreference = "Continue"
$env:GIT_TERMINAL_PROMPT = "0"   # git이 로그인 창을 기다리며 멈추지 않게 해요
$repo = Join-Path $env:USERPROFILE "ai-trading"
Set-Location $repo
$log = Join-Path $repo "kiwoom_collect.log"

function Write-Log($msg) { $msg | Out-File -Append -Encoding utf8 $log }

function Run-Step($name, [scriptblock]$cmd, [switch]$AllowFail) {
    Write-Log "--- $name"
    $out = & $cmd 2>&1 | ForEach-Object { "$_" }
    $code = $LASTEXITCODE
    if ($out) { Write-Log ($out -join "`n") }
    Write-Log "    (종료 코드 $code)"
    if ($code -ne 0 -and -not $AllowFail) {
        Write-Log "=== 실패: $name 단계에서 멈춤"
        exit 1
    }
}

Write-Log "=== $(Get-Date -Format s) 시작"
Run-Step "git fetch" { git fetch origin main kiwoom-data }
Run-Step "git checkout kiwoom-data" { git checkout -f kiwoom-data }
Run-Step "git reset" { git reset --hard origin/kiwoom-data }
Run-Step "main의 최신 스크립트 받기" { git checkout origin/main -- scripts/kiwoom_collect.py scripts/kiwoom_daily.ps1 config/watchlist.txt }
Run-Step "키움 조회" { python scripts/kiwoom_collect.py }
Run-Step "git add" { git add web/data/kiwoom scripts/kiwoom_collect.py scripts/kiwoom_daily.ps1 config/watchlist.txt }
Run-Step "git commit" { git commit -m "키움 조회 데이터 $(Get-Date -Format yyyy-MM-dd)" } -AllowFail
Run-Step "git push" { git push origin kiwoom-data }
Write-Log "=== $(Get-Date -Format s) 완료"
