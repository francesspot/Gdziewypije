🇵🇱 **Polski** | 🇬🇧 [English](README.en.md)

# 🍺 Gdziewypije

![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?logo=postgresql&logoColor=white) ![PostGIS](https://img.shields.io/badge/PostGIS-336791) ![FastAPI](https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white) ![React](https://img.shields.io/badge/React-20232A?logo=react&logoColor=61DAFB) ![Leaflet](https://img.shields.io/badge/Leaflet-199900?logo=leaflet&logoColor=white) ![Docker](https://img.shields.io/badge/Docker-2496ED?logo=docker&logoColor=white)

> 🎓 Projekt zespołowy z przedmiotu **Bazy Danych** (Politechnika Wrocławska, rok akademicki 2026/2027)

Aplikacja webowa do szukania barów we Wrocławiu, która zbiera w jednym miejscu **lokalizację, ocenę i cenę** drinków. Ceny trudno dziś porównać, bo menu często są tylko zdjęciami albo są nieaktualne. Bary pochodzą z **OpenStreetMap**, a oceny i ceny dodają użytkownicy. Projekt powstał w czterech etapach: zakres, projekt, baza danych z backendem oraz frontend z testami.

## 🙋 Mój wkład

- **Analiza i projekt**: zakres, wymagania, historyjki użytkownika, diagramy **ERD**, **BPMN** i **UML**
- **Baza danych w PostgreSQL + PostGIS**: 8 tabel w **3NF** z polami audytowymi, **widoki** (statystyki barów, aktualne ceny, top miesiąca), **funkcje** do zgłaszania i potwierdzania cen, transakcje i zapytania zaawansowane (zapytania przestrzenne, funkcje okna, HAVING)
- **Backend w FastAPI**: API dla mapy, rankingu i kont użytkowników

## ✨ Funkcje aplikacji

- **Mapa** barów (Leaflet) z przełącznikiem cena / ocena oraz bary **w pobliżu** użytkownika
- **Ranking** oparty na ocenie ważonej liczbą głosów, z wyszukiwarką, **top 3 miesiąca** i **ulubione**
- **Zgłaszanie i potwierdzanie cen**: cena, której nikt nie potwierdził przez 90 dni, dostaje oznaczenie „do weryfikacji”
- Przeglądanie bez konta, konto potrzebne tylko do dodawania treści, oraz **panel administratora**

## 🖥️ Ekrany

- **Mapa** (ekran startowy): markery barów z oceną albo ceną wybranego napoju („brak danych”, gdy ceny nie ma), przełącznik cena / ocena z listą napojów (domyślnie piwo lane 500 ml), filtr „tylko ulubione” i przycisk lokalizacji.
- **Okienko baru** (po kliknięciu markera lub nazwy): ocena i liczba ocen, własna ocena gwiazdkami, aktualne ceny z oznaczeniem „do weryfikacji”, przyciski „Zgadza się” / „Inna cena”, zgłoszenie ceny i gwiazdka ulubionych.
- **Lista**: ranking według oceny ważonej („Najlepsze” / „Najgorsze”), sekcja „Bez ocen” i wyszukiwarka po nazwie.
- **TOP**: trzy najpopularniejsze bary bieżącego miesiąca jako stosy kufli.
- **W pobliżu**: bary w promieniu od lokalizacji użytkownika, posortowane po odległości. Bez zgody na lokalizację aplikacja działa dalej.
- **Nawigacja**: trasa pieszo albo samochodem do wybranego baru. Start to własna lokalizacja, bar albo adres z podpowiedzi OpenStreetMap (Nominatim).
- **Konto**: rejestracja, logowanie i wylogowanie.
- **Panel administratora** (tylko rola `admin`): dodawanie, edycja i wyłączanie barów i napojów.

Na telefonie pasek z przyciskami TOP, Nawigacja i Lista jest na dole ekranu, a panel otwiera się i zamyka tym samym przyciskiem. W pionie nawigacja ma pola trasy u góry mapy i resztę w panelu wysuwanym od dołu, a okienko baru zamyka się przesunięciem nagłówka w dół. Aplikacja działa w pionie i w poziomie.

## 🚀 Uruchomienie od zera

### Wymagania

- Docker Desktop (Windows, macOS) albo Docker Engine z Docker Compose (Linux) – baza PostgreSQL 18 + PostGIS
- Python 3.11 lub nowszy – backend
- Node.js 20.19+ lub 22.12+ – frontend
- Dostęp do internetu – kafelki mapy, import barów, wyszukiwanie adresów i wyznaczanie tras

Komendy podane są dla Windows (`cmd`). Na Linuksie i macOS zamiast `copy` używa się `cp`, zamiast `python` – `python3`, a środowisko aktywuje się przez `source .venv/bin/activate`.

### 1. Baza danych

W katalogu głównym repozytorium:

```
copy .env.example .env
docker compose up -d
docker compose exec db psql -U gdziewypije -d gdziewypije -v ON_ERROR_STOP=1 -f /db/01_schema.sql
docker compose exec db psql -U gdziewypije -d gdziewypije -v ON_ERROR_STOP=1 -f /db/02_seed.sql
docker compose exec db psql -U gdziewypije -d gdziewypije -v ON_ERROR_STOP=1 -f /db/03_testdata.sql
```

Ostatnia komenda wgrywa dane testowe (fikcyjne bary w okolicy Rynku, oceny i ceny) i jest opcjonalna. Jeśli `psql` zaraz po `up -d` zgłosi błąd połączenia, baza jeszcze startuje – wystarczy odczekać kilka sekund. Szczegóły i reset: [`db/README.md`](db/README.md).

### 2. Backend

W katalogu `backend/`:

```
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements-dev.txt
copy .env.example .env
```

W `backend/.env` trzeba ustawić `DB_PASSWORD` (to samo hasło co w `.env` w katalogu głównym) i `JWT_SECRET` (długi losowy tekst, np. z `python -c "import secrets; print(secrets.token_hex(32))"`). Potem:

```
uvicorn src.main:app --reload
```

Backend działa pod http://127.0.0.1:8000, a http://127.0.0.1:8000/health zwraca `{"status": "ok"}`. Opis wszystkich ścieżek jest w Swaggerze: http://127.0.0.1:8000/docs. Szczegóły i typowe problemy: [`backend/README.md`](backend/README.md).

### 3. Import barów z OpenStreetMap (opcjonalnie)

W katalogu `backend/`, z aktywnym środowiskiem:

```
python -m src.import_bars
```

Pobiera z Overpass API około 150 barów i pubów z Wrocławia. Ponowne uruchomienie nie duplikuje barów, tylko je aktualizuje.

Po imporcie, w katalogu głównym, dodaje się ceny w 16 prawdziwych barach z pliku `db/ceny_barow.csv`. Bez nich zaimportowane bary pokazują „brak danych”:

```
docker compose exec db psql -U gdziewypije -d gdziewypije -v ON_ERROR_STOP=1 -f /db/05_prices.sql
```

### 4. Frontend

W drugim terminalu, w katalogu `frontend/`:

```
npm install
npm run dev
```

Aplikacja działa pod http://127.0.0.1:5173. Vite przekazuje żądania `/api` do backendu na porcie 8000, więc backend musi być uruchomiony. Plik `.env` nie jest potrzebny (domyślne ustawienia są w `frontend/.env.example`). Szczegóły i uruchomienie na telefonie: [`frontend/README.md`](frontend/README.md).

### 5. Konto administratora

Rejestracja w aplikacji zawsze tworzy zwykłe konto. Po założeniu konta rolę administratora ustawia się w bazie (w miejsce `jan@test.pl` – własny e-mail):

```
docker compose exec db psql -U gdziewypije -d gdziewypije -c "UPDATE users SET role = 'admin' WHERE email = 'jan@test.pl'"
```

Po odświeżeniu strony w oknie konta pojawia się przycisk „Panel administratora”.

## 🧪 Testy

- Backend: `pytest` w katalogu `backend/` z aktywnym środowiskiem (testy wymagają działającej bazy z `01_schema.sql`).
- Frontend: `npm run lint` i `npm run build` w katalogu `frontend/`.
- Testy przeglądarkowe Playwright: `npm run test:e2e` w katalogu `frontend/`. To automatyczne wersje TS.01 i TS.02, wymagają działającego backendu z danymi testowymi, a przed pierwszym uruchomieniem `npx playwright install chromium`. Szczegóły: [`frontend/README.md`](frontend/README.md#testy-playwright).
- Ręczne scenariusze testowe (rejestracja, ranking, ocena, zgłoszenie i potwierdzenie ceny, ulubione, bary w pobliżu, top 3 miesiąca, panel administratora, ceny napojów na mapie): [`docs/TESTY.md`](docs/TESTY.md).

## 📁 Struktura repozytorium

```
backend/   aplikacja FastAPI (ścieżki API, import barów z OSM, testy)
frontend/  aplikacja React (Vite) + Leaflet, testy Playwright
db/        skrypty SQL: schemat, dane początkowe, dane testowe
docs/      raporty etapów 1 i 2, scenariusze testowe
```

Dokumentacja projektu i powiązanie transakcji T1–T5 oraz zapytań Q1–Q3 z kodem: [`docs/README.md`](docs/README.md).

## 👥 Zespół

**Franciszek Pora** · Jakub Konieczko

---

Dane o barach: © współtwórcy OpenStreetMap (licencja ODbL).
