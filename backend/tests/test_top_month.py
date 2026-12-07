# Test top 3 miesiąca (Q3, WF.16): wynik jak v_top_month LIMIT 3.
# Wymaga działającej bazy (docker compose up -d) i pliku backend/.env.
from src.db.connection import connect


def q3_rows():
    with connect() as conn:
        rows = conn.execute(
            "SELECT bar_id, name, activity, avg_rating FROM v_top_month LIMIT 3"
        ).fetchall()
    result = []
    for row in rows:
        rating = row["avg_rating"]
        result.append(
            {
                "bar_id": row["bar_id"],
                "name": row["name"],
                "activity": int(row["activity"]),
                "avg_rating": None if rating is None else float(rating),
            }
        )
    return result


def test_top_month_matches_q3_and_is_at_most_three(client):
    response = client.get("/top-month")

    assert response.status_code == 200
    assert isinstance(response.json(), list)
    assert len(response.json()) <= 3
    assert response.json() == q3_rows()
