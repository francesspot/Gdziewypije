-- Ceny w prawdziwych barach z pliku ceny_barow.csv (raport etapu 1: „Ceny wpiszemy ręcznie dla 15–20 barów”).
-- Ceny zebrano z menu i serwisów z cenami; do bazy trafiają wiersze z czy_do_bazy = tak (16 barów).
-- Uruchamiany po 01_schema.sql, 02_seed.sql i 04_osm_bars.sql (albo imporcie barów z OSM).
--
-- Cena dostaje datę ze źródła (data_ceny), więc cena sprzed ponad 90 dni jest od razu „do weryfikacji”.
-- Cena bez daty („brak daty”, „ok. 2025”) też jest od razu do weryfikacji.
-- Ponowne uruchomienie pomija bary już dodane i ceny już zgłoszone z konta zespołu.
-- COPY czyta plik po stronie serwera, co wymaga konta superużytkownika (takie jest konto bazy z docker-compose.yml).

-- Kolumny w kolejności z nagłówka pliku; puste pole to NULL
CREATE TEMP TABLE price_rows (
    bar         text,
    address     text,
    drink       text,
    amount      numeric(8, 2),
    confidence  text,
    to_database text,
    source      text,
    price_date  text,
    notes       text
);

COPY price_rows FROM '/db/ceny_barow.csv' WITH (FORMAT csv, HEADER true, ENCODING 'UTF8');

-- Bary z pliku, które są w OSM (04_osm_bars.sql); nazwa w pliku nie zawsze jest taka jak w OSM
CREATE TEMP TABLE bar_osm (bar, osm_type, osm_id) AS VALUES
    ('Pub Pod Trzema Miotłami',    'node', 2410727323),
    ('La Sezam / Salon Bilardowy', 'node', 4747522522),
    ('Bernard',                    'node', 6176485619),
    ('Mixturium',                  'node', 1200686663),
    ('AleBrowar',                  'node', 4347953448),
    ('Graciarnia',                 'node', 9856964797),
    ('Casa de la Musica',          'node', 2892153916),
    ('Pijalnia Wódki i Piwa',      'node', 2892153924),
    ('Przedwojenna',               'node', 4679108795),
    ('Pinta Wrocław',              'node', 6091063831);

-- Napój z pliku → napój z katalogu (02_seed.sql); lampka wina to wino czerwone i białe w tej samej cenie
CREATE TEMP TABLE drink_map (drink, name, volume_ml) AS VALUES
    ('Piwo lane 0,5 l',  'Piwo lane',      500),
    ('Mojito',           'Mojito',         300),
    ('Gin z tonikiem',   'Gin z tonikiem', 300),
    ('Shot wódki 40 ml', 'Wódka',          40),
    ('Lampka wina',      'Wino czerwone',  150),
    ('Lampka wina',      'Wino białe',     150);

-- Bary z pliku, których nie ma w OSM jako bar ani pub. Współrzędne adresów z Nominatim (OpenStreetMap, 14.12.2026).
-- Bez osm_type i osm_id, tak jak bary dodane przez administratora, więc import z OSM ich nie zmienia.
INSERT INTO bars (name, address, location)
SELECT name, address, ST_SetSRID(ST_MakePoint(longitude, latitude), 4326)::geography
FROM (VALUES
    ('Setka',                              'Kazimierza Wielkiego 50', 51.1077045, 17.0316186),
    ('El Cubano',                          'Nożownicza 1',            51.1127631, 17.0317897),
    ('Le Barometre Bistro & Cocktail Bar', 'Rynek 42/lokal 2',        51.1106301, 17.0332683),
    ('Młoda Polska bistro & pianino',      'Plac Solny 4',            51.1099485, 17.0293736),
    ('Bierhalle',                          'Rynek Ratusz 24-27',      51.1102252, 17.0329789),
    ('SiSi Wrocław',                       'Rzeźnicza 32-33',         51.1106472, 17.0279287)
) AS t (name, address, latitude, longitude)
WHERE NOT EXISTS (SELECT 1 FROM bars b WHERE b.name = t.name AND b.osm_type IS NULL);

DO $$
DECLARE
    v_team_id  integer;
    v_row      record;
    v_price_id integer;
    v_date     timestamptz;
BEGIN
    -- Ceny zgłasza konto zespołu (T2: +5 punktów za każdą). Zastępczy hash, więc nie da się na nie zalogować.
    SELECT id INTO v_team_id FROM users WHERE email = 'zespol@gdziewypije.pl';
    IF v_team_id IS NULL THEN
        v_team_id := register_user('zespol@gdziewypije.pl', 'test-hash', 'Zespół Gdziewypije');
    END IF;

    -- Bar z OSM po identyfikatorze, a bar spoza OSM po nazwie; lampka wina daje dwa wiersze
    FOR v_row IN
        SELECT r.bar, r.drink, r.amount, r.price_date, b.id AS bar_id, d.id AS drink_id
        FROM price_rows r
        LEFT JOIN bar_osm m ON m.bar = r.bar
        LEFT JOIN bars b
            ON (b.osm_type = m.osm_type AND b.osm_id = m.osm_id)
            OR (m.bar IS NULL AND b.name = r.bar AND b.osm_type IS NULL)
        LEFT JOIN drink_map dm ON dm.drink = r.drink
        LEFT JOIN drinks d ON d.name = dm.name AND d.volume_ml = dm.volume_ml
        WHERE r.to_database = 'tak'
    LOOP
        IF v_row.bar_id IS NULL THEN
            RAISE EXCEPTION 'Nieznany bar z pliku: % – czy bary z OSM są w bazie?', v_row.bar;
        END IF;
        IF v_row.drink_id IS NULL THEN
            RAISE EXCEPTION 'Napój z pliku bez odpowiednika w katalogu: %', v_row.drink;
        END IF;

        IF NOT EXISTS (
            SELECT 1 FROM prices
            WHERE bar_id = v_row.bar_id AND drink_id = v_row.drink_id AND reported_by = v_team_id
        ) THEN
            -- Data ze źródła: pełna data albo sam miesiąc (pierwszy dzień). Bez daty 91 dni wstecz,
            -- bo v_current_prices oznacza „do weryfikacji” ceny bez potwierdzenia od ponad 90 dni.
            v_date := CASE
                WHEN v_row.price_date ~ '^\d{4}-\d{2}-\d{2}$' THEN v_row.price_date::date
                WHEN v_row.price_date ~ '^\d{4}-\d{2}$' THEN (v_row.price_date || '-01')::date
                ELSE now() - interval '91 days'
            END;

            -- report_price zapisuje bieżący czas, więc datę ze źródła ustawia się po zgłoszeniu (jak w 03_testdata.sql)
            v_price_id := report_price(v_row.bar_id, v_row.drink_id, v_row.amount, v_team_id);
            UPDATE prices SET created_at = v_date, last_confirmed_at = v_date WHERE id = v_price_id;
        END IF;
    END LOOP;
END;
$$;
