# Baza danych

Skrypty SQL dla PostgreSQL 18 + PostGIS, zgodne z ERD z raportu etapu 2. Uruchamiane w tej kolejności:

1. `01_schema.sql` – 8 tabel, wyzwalacz `updated_at`, indeksy, widoki (`v_bar_stats`, `v_current_prices`, `v_top_month`) i funkcje (`register_user`, `report_price`, `confirm_price`)
2. `02_seed.sql` – katalog napojów
3. `03_testdata.sql` – dane testowe: użytkownicy, bary w okolicy Rynku, oceny, ulubione, ceny, potwierdzenia (opcjonalnie)
4. `04_osm_bars.sql` – 150 prawdziwych barów: zrzut importu z OpenStreetMap, żeby baza od zera miała je bez internetu
5. `05_prices.sql` – ceny w 16 prawdziwych barach z pliku `ceny_barow.csv` (raport etapu 1: „Ceny wpiszemy ręcznie dla 15–20 barów”)

## Utworzenie bazy

W katalogu głównym repozytorium (wymaga Docker Desktop i pliku `.env`, wzór w `.env.example`):

```
docker compose up -d
docker compose exec db psql -U gdziewypije -d gdziewypije -v ON_ERROR_STOP=1 -f /db/01_schema.sql
docker compose exec db psql -U gdziewypije -d gdziewypije -v ON_ERROR_STOP=1 -f /db/02_seed.sql
docker compose exec db psql -U gdziewypije -d gdziewypije -v ON_ERROR_STOP=1 -f /db/03_testdata.sql
docker compose exec db psql -U gdziewypije -d gdziewypije -v ON_ERROR_STOP=1 -f /db/04_osm_bars.sql
docker compose exec db psql -U gdziewypije -d gdziewypije -v ON_ERROR_STOP=1 -f /db/05_prices.sql
```

`05_prices.sql` wskazuje bary z OSM przez ich identyfikator, więc wymaga `04_osm_bars.sql` albo importu barów (`python -m src.import_bars` w `backend/`, opis w [`backend/README.md`](../backend/README.md)). Plik CSV czyta poleceniem `COPY` po stronie serwera, co działa na koncie bazy z `docker-compose.yml` (superużytkownik).

Katalog `db/` jest zamontowany w kontenerze jako `/db`. Jeśli `psql` zaraz po `up -d` zgłosi błąd połączenia, baza jeszcze startuje – wystarczy odczekać kilka sekund.

Dane zostają w wolumenie Dockera po `docker compose stop` i ponownym `up -d`. Skrypty uruchamia się raz:

- `01_schema.sql` przy istniejących tabelach kończy się błędem i niczego nie usuwa,
- `02_seed.sql` można uruchomić ponownie, pomija istniejące napoje,
- `03_testdata.sql` przy ponownym uruchomieniu kończy się błędem duplikatu i niczego nie zapisuje,
- `04_osm_bars.sql` można uruchomić ponownie, pomija bary już zapisane (także po imporcie),
- `05_prices.sql` można uruchomić ponownie, pomija bary już dodane i ceny już zgłoszone z konta zespołu.

## Reset od zera

Usuwa wszystkie dane:

```
docker compose down -v
```

Potem ponownie komendy z sekcji „Utworzenie bazy”.

## Konsola SQL

```
docker compose exec db psql -U gdziewypije -d gdziewypije
```

Przykładowe zapytania z raportu etapu 2 (na danych testowych):

```sql
-- Q1: bary w promieniu 2 km od Rynku
SELECT b.name, s.avg_rating,
       ST_Distance(b.location, ST_MakePoint(17.032, 51.110)::geography) AS odleglosc_m
FROM bars b
JOIN v_bar_stats s ON s.bar_id = b.id
WHERE ST_DWithin(b.location, ST_MakePoint(17.032, 51.110)::geography, 2000)
ORDER BY odleglosc_m;

-- Q2: ranking według oceny ważonej
SELECT RANK() OVER (ORDER BY s.weighted_score DESC) AS miejsce,
       b.name, s.avg_rating, s.ratings_count, s.weighted_score
FROM bars b
JOIN v_bar_stats s ON s.bar_id = b.id
WHERE s.ratings_count > 0
ORDER BY miejsce;

-- Q3: top 3 miesiąca
SELECT name, activity, avg_rating FROM v_top_month LIMIT 3;
```

Wyjście z konsoli: `\q`.
