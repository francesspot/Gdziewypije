-- Ceny w prawdziwych barach z OpenStreetMap (raport etapu 1: „Ceny wpiszemy ręcznie dla 15–20 barów”).
-- Uruchamiany po 01_schema.sql, 02_seed.sql i imporcie barów z OSM (python -m src.import_bars).
--
-- Lista obejmuje 20 barów najbliżej Rynku. Bary są wskazane przez typ i identyfikator OSM,
-- więc nie zależą od kolejności id w bazie; nazwa jest tylko dla czytelności.
-- Wiersz bez kwoty (NULL) jest pomijany, więc plik działa także częściowo wypełniony.
-- Kolejny napój w barze to nowy wiersz z nazwą i pojemnością z 02_seed.sql.
-- Ponowne uruchomienie pomija ceny już zgłoszone z konta zespołu, więc wolno dopisywać wiersze
-- i uruchamiać plik jeszcze raz. Zmiana kwoty w istniejącym wierszu nie zmienia już zapisanej ceny.

DO $$
DECLARE
    v_team_id  integer;
    v_bar_id   integer;
    v_drink_id integer;
    v_row      record;
BEGIN
    -- Ceny zgłasza konto zespołu (T2: +5 punktów za każdą). Zastępczy hash, więc nie da się na nie zalogować.
    SELECT id INTO v_team_id FROM users WHERE email = 'zespol@gdziewypije.pl';
    IF v_team_id IS NULL THEN
        v_team_id := register_user('zespol@gdziewypije.pl', 'test-hash', 'Zespół Gdziewypije');
    END IF;

    FOR v_row IN
        SELECT osm_type, osm_id, bar_name, drink_name, volume_ml, amount::numeric AS amount
        FROM (VALUES
            -- (typ OSM, id OSM, nazwa baru, napój, pojemność w ml, cena w zł)
            ('node', 2892153924,  'Pijalnia Wódki i Piwa',    'Piwo lane', 500, NULL),
            ('node', 1533817154,  'Disparo',                  'Piwo lane', 500, NULL),
            ('node', 2892153916,  'Casa de la Musica',        'Piwo lane', 500, NULL),
            ('node', 7126967484,  'Chicas & Gorillas',        'Piwo lane', 500, NULL),
            ('node', 1539960141,  'PRL',                      'Piwo lane', 500, NULL),
            ('node', 3909275243,  'Pijawka',                  'Piwo lane', 500, NULL),
            ('node', 6176485619,  'Bernard',                  'Piwo lane', 500, NULL),
            ('node', 6164713155,  'Pijana Wiśnia',            'Piwo lane', 500, NULL),
            ('node', 6164713156,  'Biały Nalew',              'Piwo lane', 500, NULL),
            ('node', 5522997772,  'The Special One',          'Piwo lane', 500, NULL),
            ('node', 1200686663,  'Mixturium',                'Piwo lane', 500, NULL),
            ('node', 9206452246,  'Przybij Piątaka',          'Piwo lane', 500, NULL),
            ('node', 6350712442,  'Nowino',                   'Piwo lane', 500, NULL),
            ('node', 4747522522,  'Salon Bilardowy La Sezam', 'Piwo lane', 500, NULL),
            ('node', 1533817161,  '13 Igieł',                 'Piwo lane', 500, NULL),
            ('node', 4679108795,  'Przedwojenna',             'Piwo lane', 500, NULL),
            ('node', 300461010,   'Małgosia',                 'Piwo lane', 500, NULL),
            ('node', 2410727323,  'Pub Pod Trzema Miotłami',  'Piwo lane', 500, NULL),
            ('node', 1093885062,  'Czeski Film',              'Piwo lane', 500, NULL),
            ('node', 1200931109,  'Miodosytnia',              'Piwo lane', 500, NULL)
        ) AS t (osm_type, osm_id, bar_name, drink_name, volume_ml, amount)
        WHERE amount IS NOT NULL
    LOOP
        SELECT id INTO v_bar_id FROM bars WHERE osm_type = v_row.osm_type AND osm_id = v_row.osm_id;
        IF v_bar_id IS NULL THEN
            RAISE EXCEPTION 'Brak baru % (% %) – czy import z OSM był uruchomiony?',
                v_row.bar_name, v_row.osm_type, v_row.osm_id;
        END IF;

        SELECT id INTO v_drink_id FROM drinks WHERE name = v_row.drink_name AND volume_ml = v_row.volume_ml;
        IF v_drink_id IS NULL THEN
            RAISE EXCEPTION 'Brak napoju % % ml w katalogu (02_seed.sql)', v_row.drink_name, v_row.volume_ml;
        END IF;

        IF NOT EXISTS (
            SELECT 1 FROM prices WHERE bar_id = v_bar_id AND drink_id = v_drink_id AND reported_by = v_team_id
        ) THEN
            PERFORM report_price(v_bar_id, v_drink_id, v_row.amount, v_team_id);
        END IF;
    END LOOP;
END;
$$;
