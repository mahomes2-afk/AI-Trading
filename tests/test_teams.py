from ai_trading.teams import TEAMS, get_team


def test_all_planned_teams_exist():
    keys = {t.key for t in TEAMS}
    assert keys == {"news", "earnings", "screener", "buffett", "risk", "budget", "alert", "short_term", "tax", "chart", "reference"}


def test_get_team():
    assert get_team("buffett").stage == 2
    assert get_team("risk").stage == 2
