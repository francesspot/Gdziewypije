# Dokumentacja

Dokumentacja projektu jest wiążąca dla kodu.

- `Etap1_Gdziewypije.pdf` – raport etapu 1: zakres, wymagania WB, historyjki HU
- `Etap2_Gdziewypije.pdf` – raport etapu 2: ERD, transakcje T, zapytania Q, wymagania WF/WNF, przypadki użycia PU
- `TESTY.md` – ręczne scenariusze testowe aplikacji

## Backend (etap 3)

Uruchomienie bazy i backendu, lista ścieżek API i przykładowe wywołania: [`backend/README.md`](../backend/README.md). Skrypty bazy: [`db/README.md`](../db/README.md). Po uruchomieniu backendu opis każdej ścieżki jest w Swaggerze: http://127.0.0.1:8000/docs.

Transakcje i zapytania z raportu etapu 2 w kodzie:

| Raport | Baza | Ścieżka API |
|---|---|---|
| T1 rejestracja: konto i profil (PU.01) | funkcja `register_user` | `POST /auth/register` |
| T2 zgłoszenie ceny i 5 punktów (PU.02) | funkcja `report_price` | `POST /bars/{bar_id}/prices` |
| T3 potwierdzenie ceny i 1 punkt (PU.03) | funkcja `confirm_price` | `POST /prices/{price_id}/confirmations` |
| T4 dodanie lub zmiana oceny (PU.04) | `INSERT ... ON CONFLICT DO UPDATE` w `ratings` | `PUT /bars/{bar_id}/rating` |
| T5 dodanie i usunięcie ulubionego | `INSERT` i `DELETE` w `favorites` | `POST` i `DELETE /bars/{bar_id}/favorite` |
| Q1 bary w pobliżu | `ST_DWithin` i `ST_Distance` z widokiem `v_bar_stats` | `GET /nearby` |
| Q2 ranking według oceny ważonej | `RANK()` na widoku `v_bar_stats` | `GET /ranking` |
| Q3 top 3 miesiąca | widok `v_top_month` | `GET /top-month` |

## Frontend (etap 4)

Uruchomienie, połączenie z backendem i struktura kodu: [`frontend/README.md`](../frontend/README.md). Uruchomienie całej aplikacji od zera i opis ekranów: [`README.md`](../README.md).

Przypadki użycia, transakcje i zapytania z raportu etapu 2 w interfejsie oraz scenariusze, które je sprawdzają ([`TESTY.md`](TESTY.md)):

| Raport | Ekran | Scenariusz |
|---|---|---|
| PU.01 rejestracja (T1) | Konto → „Rejestracja” | TS.01 |
| PU.02 zgłoszenie ceny (T2) | Okienko baru → „Zgłoś cenę” | TS.04 |
| PU.03 potwierdzenie ceny (T3) | Okienko baru → „Zgadza się” / „Inna cena” | TS.04 |
| PU.04 ocena baru (T4) | Okienko baru → „Twoja ocena” | TS.03 |
| WB.02 cena napoju na mapie | Mapa → „$” i lista napojów pod przełącznikiem | TS.09 |
| T5 ulubione | Gwiazdka na Liście i w okienku baru, mapa → „Tylko ulubione” | TS.05 |
| Q1 bary w pobliżu | Mapa → „Pokaż swoją lokalizację” → panel „W pobliżu” | TS.06 |
| Q2 ranking | Lista | TS.02 |
| Q3 top 3 miesiąca | TOP | TS.07 |
| WF.18 zarządzanie barami i napojami | Konto → „Panel administratora”, okienko baru → „wyłącz” przy cenie | TS.08 |

TS.01 i TS.02 mają też wersje automatyczne w Playwright (`frontend/e2e/`, uruchomienie w [`frontend/README.md`](../frontend/README.md#testy-playwright)).

## Zmiany względem raportów

Raporty etapów 1 i 2 są oddane jako PDF, więc zmiany założeń wprowadzone w czasie implementacji są opisane tutaj. Pozostałe wymagania, transakcje i zapytania działają tak, jak w raportach.

| Raport | Zmiana | Powód | Gdzie |
|---|---|---|---|
| ERD, tabela `bars` (etap 2) | Obok `osm_id` jest kolumna `osm_type` (`node`, `way` albo `relation`). Unikalna jest para (`osm_type`, `osm_id`), a bar dodany przez administratora ma obie kolumny puste. | Po tej parze import rozpoznaje bar przy ponownym uruchomieniu i nie tworzy duplikatu (WNF.10). Sam `osm_id` nie wystarcza, bo numer w OpenStreetMap jest unikalny tylko w obrębie typu: punkt i obrys budynku mogą mieć ten sam numer, a import nadpisałby wtedy jeden bar drugim. | `db/01_schema.sql`, `backend/src/import_bars.py` |
| PU.03, WF.12 (etap 2) | Autor ceny nie może jej potwierdzić: „Zgadza się” przy własnej cenie daje błąd 409 „Nie można potwierdzić własnej ceny”. „Inna cena” zostaje dozwolona, żeby autor mógł poprawić własną pomyłkę. | Zgłoszenie liczy się jako pierwsze potwierdzenie autora. Bez blokady autor dostawał dodatkowy punkt (6 zamiast 5) i mógł sam odświeżyć datę swojej ceny, odsuwając oznaczenie „do weryfikacji”. | `backend/src/api/prices.py`, test w `backend/tests/test_prices.py`, TS.04 krok 6 |
| WB.13 (etap 1, „Won't”: wyznaczanie tras) | Aplikacja ma ekran Nawigacja: trasa pieszo albo samochodem do baru, z podpowiedziami adresów punktu startowego. | Rozszerzenie dodane w etapie 4. Działa tylko we frontendzie i korzysta z zewnętrznych usług OpenStreetMap (OSRM, Nominatim), więc nie zmienia bazy danych, transakcji ani API backendu. | `frontend/src/components/NavigationPanel.jsx`, `fetchOsrmRoute.js`, `fetchGeocode.js` |
