# Testy cen: zgłoszenie ceny (T2, PU.02) i potwierdzenie ceny (T3, PU.03).
# Wymagają działającej bazy (docker compose up -d) i pliku backend/.env.
# Bar, napój i konta są tworzone w fixturach, więc testy nie zależą od danych z 03_testdata.sql.
import uuid

import pytest

from src.db.connection import connect


@pytest.fixture
def bar():
    with connect() as conn:
        bar_id = conn.execute(
            "INSERT INTO bars (name, location) VALUES ('Bar testowy', ST_Point(17.03, 51.11, 4326)) RETURNING id"
        ).fetchone()["id"]
    yield bar_id
    # Potwierdzenia wskazują na ceny, a ceny na bar kluczem obcym, więc są usuwane w tej kolejności
    with connect() as conn:
        conn.execute(
            "DELETE FROM price_confirmations WHERE price_id IN (SELECT id FROM prices WHERE bar_id = %s)",
            (bar_id,),
        )
        conn.execute("DELETE FROM prices WHERE bar_id = %s", (bar_id,))
        conn.execute("DELETE FROM bars WHERE id = %s", (bar_id,))


@pytest.fixture
def drink():
    # Losowa nazwa, bo para (name, volume_ml) jest unikalna
    with connect() as conn:
        drink_id = conn.execute(
            "INSERT INTO drinks (name, category, volume_ml) VALUES (%s, 'beer', 500) RETURNING id",
            (f"Piwo testowe {uuid.uuid4().hex[:8]}",),
        ).fetchone()["id"]
    yield drink_id
    with connect() as conn:
        conn.execute(
            "DELETE FROM price_confirmations WHERE price_id IN (SELECT id FROM prices WHERE drink_id = %s)",
            (drink_id,),
        )
        conn.execute("DELETE FROM prices WHERE drink_id = %s", (drink_id,))
        conn.execute("DELETE FROM drinks WHERE id = %s", (drink_id,))


def create_user(client):
    email = f"test-{uuid.uuid4().hex[:12]}@test.pl"
    body = client.post(
        "/auth/register",
        json={"email": email, "password": "tajnehaslo", "display_name": "Tester"},
    ).json()
    return {"id": body["user"]["id"], "headers": {"Authorization": f"Bearer {body['access_token']}"}}


def delete_user(user_id):
    with connect() as conn:
        conn.execute(
            """
            DELETE FROM price_confirmations
            WHERE user_id = %s OR price_id IN (SELECT id FROM prices WHERE reported_by = %s)
            """,
            (user_id, user_id),
        )
        conn.execute("DELETE FROM prices WHERE reported_by = %s", (user_id,))
        conn.execute("DELETE FROM user_profiles WHERE user_id = %s", (user_id,))
        conn.execute("DELETE FROM users WHERE id = %s", (user_id,))


@pytest.fixture
def user(client):
    created = create_user(client)
    yield created
    delete_user(created["id"])


@pytest.fixture
def other_user(client):
    # Druga osoba, która potwierdza cenę zgłoszoną przez user
    created = create_user(client)
    yield created
    delete_user(created["id"])


def report(client, bar, drink, user, amount=12.5):
    response = client.post(f"/bars/{bar}/prices", json={"drink_id": drink, "amount": amount}, headers=user["headers"])
    return response.json()["price_id"]


def make_price_old(price_id, days=91):
    # Cofnięcie daty ostatniego potwierdzenia zamiast czekania 90 dni
    with connect() as conn:
        conn.execute(
            "UPDATE prices SET last_confirmed_at = now() - make_interval(days => %s) WHERE id = %s",
            (days, price_id),
        )


def points(user_id):
    with connect() as conn:
        return conn.execute("SELECT points FROM user_profiles WHERE user_id = %s", (user_id,)).fetchone()["points"]


def price_count(bar_id):
    with connect() as conn:
        return conn.execute("SELECT count(*) AS n FROM prices WHERE bar_id = %s", (bar_id,)).fetchone()["n"]


def test_report_price_saves_price_and_adds_5_points(client, bar, drink, user):
    response = client.post(f"/bars/{bar}/prices", json={"drink_id": drink, "amount": 12.5}, headers=user["headers"])

    assert response.status_code == 201
    assert response.json()["amount"] == 12.5
    assert response.json()["needs_verification"] is False
    # T2: cena i punkty zapisane razem
    assert price_count(bar) == 1
    assert points(user["id"]) == 5


def test_confirm_price_removes_needs_verification_and_adds_1_point(client, bar, drink, user, other_user):
    price_id = report(client, bar, drink, user)
    make_price_old(price_id)

    response = client.post(f"/prices/{price_id}/confirmations", json={}, headers=other_user["headers"])

    assert response.status_code == 201
    # PU.03 (4): etykieta znika, bo potwierdzenie odświeża datę ceny
    assert response.json()["needs_verification"] is False
    assert client.get(f"/bars/{bar}/prices").json()[0]["needs_verification"] is False
    # T3: potwierdzenie i punkt zapisane razem
    assert points(other_user["id"]) == 1
