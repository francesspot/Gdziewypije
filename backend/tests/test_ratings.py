# Test oceny baru (T4, PU.04): druga ocena tej samej osoby zastępuje pierwszą.
# Wymaga działającej bazy (docker compose up -d) i pliku backend/.env.
import uuid

import pytest

from src.db.connection import connect


@pytest.fixture
def bar():
    with connect() as conn:
        bar_id = conn.execute(
            "INSERT INTO bars (name, location) VALUES ('Bar oceny', ST_Point(17.03, 51.11, 4326)) RETURNING id"
        ).fetchone()["id"]
    yield bar_id
    with connect() as conn:
        conn.execute("DELETE FROM ratings WHERE bar_id = %s", (bar_id,))
        conn.execute("DELETE FROM bars WHERE id = %s", (bar_id,))


def create_user(client):
    email = f"test-{uuid.uuid4().hex[:12]}@test.pl"
    body = client.post(
        "/auth/register",
        json={"email": email, "password": "tajnehaslo", "display_name": "Tester"},
    ).json()
    return {"id": body["user"]["id"], "headers": {"Authorization": f"Bearer {body['access_token']}"}}


def delete_user(user_id):
    with connect() as conn:
        conn.execute("DELETE FROM ratings WHERE user_id = %s", (user_id,))
        conn.execute("DELETE FROM user_profiles WHERE user_id = %s", (user_id,))
        conn.execute("DELETE FROM users WHERE id = %s", (user_id,))


@pytest.fixture
def user(client):
    created = create_user(client)
    yield created
    delete_user(created["id"])


def stored_ratings(bar_id):
    with connect() as conn:
        return conn.execute(
            "SELECT user_id, bar_id, value FROM ratings WHERE bar_id = %s ORDER BY user_id",
            (bar_id,),
        ).fetchall()


def test_second_rating_from_same_user_replaces_first(client, bar, user):
    first = client.put(f"/bars/{bar}/rating", json={"value": 5}, headers=user["headers"])
    second = client.put(f"/bars/{bar}/rating", json={"value": 3}, headers=user["headers"])
    rows = stored_ratings(bar)

    assert first.status_code == 200
    assert first.json() == {"user_id": user["id"], "bar_id": bar, "value": 5}
    assert second.status_code == 200
    assert second.json() == {"user_id": user["id"], "bar_id": bar, "value": 3}
    assert rows == [{"user_id": user["id"], "bar_id": bar, "value": 3}]
