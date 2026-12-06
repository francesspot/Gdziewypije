# Test dostępu do ścieżek administratora: zwykły użytkownik dostaje 403 (WNF.06).
# Wymaga działającej bazy (docker compose up -d) i pliku backend/.env.
import uuid

import pytest

from src.db.connection import connect

PASSWORD = "tajnehaslo"


@pytest.fixture
def tag():
    # Przedrostek e-maila konta z testu, po którym konto jest sprzątane
    value = f"test-{uuid.uuid4().hex[:12]}"
    yield value
    pattern = f"{value}%"
    with connect() as conn:
        conn.execute(
            "DELETE FROM user_profiles WHERE user_id IN (SELECT id FROM users WHERE email LIKE %s)",
            (pattern,),
        )
        conn.execute("DELETE FROM users WHERE email LIKE %s", (pattern,))


def auth_headers(client, email):
    token = client.post(
        "/auth/register",
        json={"email": email, "password": PASSWORD, "display_name": "Tester"},
    ).json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture
def user_headers(client, tag):
    return auth_headers(client, f"{tag}-user@test.pl")


def bar_data(tag, **changes):
    return {
        "name": f"{tag} Bar",
        "address": "Rynek 1",
        "opening_hours": "Mo-Su 16:00-02:00",
        "latitude": 51.11,
        "longitude": 17.03,
        **changes,
    }


def drink_data(tag, **changes):
    return {"name": f"{tag} Negroni", "category": "cocktail", "volume_ml": 200, **changes}


# Wszystkie ścieżki modułu z poprawnymi danymi, żeby odmowa wynikała z roli, a nie z walidacji
ADMIN_ROUTES = [
    ("get", "/admin/bars", None),
    ("post", "/admin/bars", bar_data("x")),
    ("put", "/admin/bars/1", bar_data("x")),
    ("patch", "/admin/bars/1", {"is_active": False}),
    ("get", "/admin/drinks", None),
    ("post", "/admin/drinks", drink_data("x")),
    ("put", "/admin/drinks/1", drink_data("x")),
    ("patch", "/admin/drinks/1", {"is_active": False}),
    ("patch", "/admin/prices/1", {"is_active": False}),
]


@pytest.mark.parametrize(("method", "path", "body"), ADMIN_ROUTES)
def test_admin_route_for_regular_user_returns_403(client, user_headers, method, path, body):
    response = client.request(method, path, json=body, headers=user_headers)

    assert response.status_code == 403
    assert response.json() == {"detail": "Brak uprawnień administratora"}
