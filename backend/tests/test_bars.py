# Test rankingu barów według oceny ważonej (Q2, WF.05).
# Wymaga działającej bazy (docker compose up -d) i pliku backend/.env.
# Bary i oceny są tworzone w teście, więc nie zależą od 03_testdata.sql.
import uuid

import pytest

from src.db.connection import connect


@pytest.fixture
def tag():
    value = f"test-{uuid.uuid4().hex[:12]}"
    yield value
    pattern = f"{value}%"
    with connect() as conn:
        conn.execute(
            "DELETE FROM ratings WHERE bar_id IN (SELECT id FROM bars WHERE name LIKE %s)",
            (pattern,),
        )
        conn.execute("DELETE FROM bars WHERE name LIKE %s", (pattern,))
        conn.execute(
            "DELETE FROM user_profiles WHERE user_id IN (SELECT id FROM users WHERE email LIKE %s)",
            (pattern,),
        )
        conn.execute("DELETE FROM users WHERE email LIKE %s", (pattern,))


def insert_bar(name):
    with connect() as conn:
        return conn.execute(
            """
            INSERT INTO bars (name, address, opening_hours, location)
            VALUES (%s, 'Rynek 1', 'Mo-Su 12:00-02:00', ST_Point(17.03, 51.11, 4326))
            RETURNING id
            """,
            (name,),
        ).fetchone()["id"]


def insert_user(email):
    with connect() as conn:
        return conn.execute(
            "SELECT register_user(%s, 'test-hash', 'Tester') AS id",
            (email,),
        ).fetchone()["id"]


def insert_rating(user_id, bar_id, value):
    with connect() as conn:
        conn.execute(
            "INSERT INTO ratings (user_id, bar_id, value) VALUES (%s, %s, %s)",
            (user_id, bar_id, value),
        )


def test_ranking_puts_many_good_ratings_ahead_of_single_five(client, tag):
    many = insert_bar(f"{tag} Dużo dobrych")
    single = insert_bar(f"{tag} Jedna piatka")
    insert_bar(f"{tag} Bez ocen")
    users = [insert_user(f"{tag}-{i}@test.pl") for i in range(8)]
    for user_id in users:
        insert_rating(user_id, many, 5)
    insert_rating(users[0], single, 5)

    response = client.get("/ranking")
    rows = [bar for bar in response.json() if bar["name"].startswith(tag)]
    by_name = {bar["name"]: bar for bar in rows}

    assert response.status_code == 200
    assert f"{tag} Bez ocen" not in [bar["name"] for bar in response.json()]
    assert by_name[f"{tag} Jedna piatka"]["weighted_score"] == 3.33
    assert by_name[f"{tag} Dużo dobrych"]["rank"] < by_name[f"{tag} Jedna piatka"]["rank"]
