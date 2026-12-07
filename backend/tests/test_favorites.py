# Test ulubionych (T5, WF.14): dodanie baru do ulubionych i odrzucenie duplikatu.
# Wymaga działającej bazy (docker compose up -d) i pliku backend/.env.
import uuid

import pytest

from src.db.connection import connect


@pytest.fixture
def bar():
    with connect() as conn:
        bar_id = conn.execute(
            "INSERT INTO bars (name, location) VALUES ('Bar ulubione', ST_Point(17.03, 51.11, 4326)) RETURNING id"
        ).fetchone()["id"]
    yield bar_id
    with connect() as conn:
        conn.execute("DELETE FROM favorites WHERE bar_id = %s", (bar_id,))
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
        conn.execute("DELETE FROM favorites WHERE user_id = %s", (user_id,))
        conn.execute("DELETE FROM user_profiles WHERE user_id = %s", (user_id,))
        conn.execute("DELETE FROM users WHERE id = %s", (user_id,))


@pytest.fixture
def user(client):
    created = create_user(client)
    yield created
    delete_user(created["id"])


def test_add_favorite_then_duplicate_returns_409(client, bar, user):
    first = client.post(f"/bars/{bar}/favorite", headers=user["headers"])
    second = client.post(f"/bars/{bar}/favorite", headers=user["headers"])

    assert first.status_code == 201
    assert first.json()["user_id"] == user["id"]
    assert first.json()["bar_id"] == bar
    assert second.status_code == 409
    assert second.json()["detail"] == "Bar jest już w ulubionych"
