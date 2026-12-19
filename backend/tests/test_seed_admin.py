import pytest

from scripts import seed_admin


def test_short_password_rejected(monkeypatch):
    monkeypatch.setattr("sys.argv", ["seed_admin", "--email", "a@b.in", "--name", "A", "--password", "short"])
    with pytest.raises(SystemExit, match="at least 8"):
        seed_admin.main()


def test_prompt_mismatch_rejected(monkeypatch):
    answers = iter(["longenough1", "different1"])
    monkeypatch.setattr("sys.argv", ["seed_admin", "--email", "a@b.in", "--name", "A"])
    monkeypatch.setattr(seed_admin.getpass, "getpass", lambda prompt="": next(answers))
    with pytest.raises(SystemExit, match="do not match"):
        seed_admin.main()
