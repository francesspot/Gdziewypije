# Test importu barów z OSM (WNF.10): zapis bez duplikatów i wyłączanie barów, których import już nie widzi.
# Wymaga działającej bazy i cofa transakcję, więc nic nie zostaje w bazie.
import pytest

from src.db.connection import connect
from src.import_bars import save_bars


@pytest.fixture
def db():
    # Transakcja testu jest cofana, także gdy asercja nie przejdzie
    conn = connect()
    try:
        yield conn
    finally:
        conn.rollback()
        conn.close()


def _bar(osm_id, **changes):
    # Ujemne osm_id nie występuje w OSM, więc test nie zderzy się z prawdziwym barem
    return {
        "osm_type": "node",
        "osm_id": osm_id,
        "name": f"Test Import {osm_id}",
        "address": "Rynek 1",
        "opening_hours": "Mo-Su 12:00-02:00",
        "latitude": 51.11,
        "longitude": 17.03,
        **changes,
    }


def _stored(conn, osm_id):
    return conn.execute(
        """
        SELECT id, name, address, opening_hours, is_active,
               ST_Y(location::geometry) AS latitude,
               ST_X(location::geometry) AS longitude
        FROM bars
        WHERE osm_type = 'node' AND osm_id = %s
        """,
        (osm_id,),
    ).fetchone()


def test_save_bars_updates_same_row_and_deactivates_missing_one(db):
    kept_id = -91001
    gone_id = -91002
    # Wyłączenie dotyczy każdego aktywnego baru OSM spoza listy, nie tylko barów z tego testu
    active_before = db.execute(
        "SELECT count(*) AS n FROM bars WHERE osm_type IS NOT NULL AND is_active"
    ).fetchone()["n"]
    first = save_bars(db, [_bar(kept_id), _bar(gone_id, name="Znika")])
    kept = _stored(db, kept_id)

    assert first["inserted"] == 2
    assert first["updated"] == 0
    assert first["deactivated"] == active_before
    assert kept["latitude"] == pytest.approx(51.11)
    assert kept["longitude"] == pytest.approx(17.03)

    changed = _bar(kept_id, name="Nowa nazwa", address="Odrzańska 2", opening_hours=None, latitude=51.12)
    second = save_bars(db, [changed])
    kept_again = _stored(db, kept_id)
    gone = _stored(db, gone_id)

    assert second["inserted"] == 0
    assert second["updated"] == 1
    assert second["deactivated"] == 1
    assert kept_again["id"] == kept["id"]
    assert kept_again["name"] == "Nowa nazwa"
    assert kept_again["address"] == "Odrzańska 2"
    assert kept_again["opening_hours"] is None
    assert kept_again["is_active"] is True
    assert kept_again["latitude"] == pytest.approx(51.12)
    assert gone["is_active"] is False

    # Powrót w OSM nie włącza baru wyłączonego wcześniejszym importem (WB.11)
    third = save_bars(db, [_bar(kept_id), _bar(gone_id)])
    assert third["inserted"] == 0
    assert _stored(db, gone_id)["is_active"] is False
