# Testy kont: rejestracja (T1, PU.01) i zapis hasła jako hash (WNF.02).
# Wymagają działającej bazy (docker compose up -d) i pliku backend/.env.
import uuid

import pytest

from src.db.connection import connect
from src.security import decode_access_token

PASSWORD = "tajnehaslo"


@pytest.fixture
def email():
    # Losowy adres, żeby testy nie zderzały się z danymi testowymi ani ze sobą
    address = f"test-{uuid.uuid4().hex[:12]}@test.pl"
    yield address
    # Sprzątanie po teście: konto testowe jest usuwane razem z profilem
    with connect() as conn:
        conn.execute(
            "DELETE FROM user_profiles WHERE user_id IN (SELECT id FROM users WHERE email = %s)",
            (address,),
        )
        conn.execute("DELETE FROM users WHERE email = %s", (address,))


def register(client, email):
    return client.post(
        "/auth/register",
        json={"email": email, "password": PASSWORD, "display_name": "Tester"},
    )


def test_register_creates_account_with_profile_and_returns_token(client, email):
    response = register(client, email)

    assert response.status_code == 201
    body = response.json()
    assert body["token_type"] == "bearer"
    assert decode_access_token(body["access_token"]) == body["user"]["id"]
    assert body["user"]["email"] == email
    assert body["user"]["role"] == "user"
    assert body["user"]["display_name"] == "Tester"


def test_register_stores_password_as_hash(client, email):
    register(client, email)

    with connect() as conn:
        row = conn.execute("SELECT password_hash FROM users WHERE email = %s", (email,)).fetchone()

    # WNF.02: w bazie jest hash Argon2, a nie jawne hasło
    assert row["password_hash"] != PASSWORD
    assert row["password_hash"].startswith("$argon2")
