🇵🇱 [Polski](README.md) | 🇬🇧 **English**

# 🍺 Gdziewypije

![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?logo=postgresql&logoColor=white) ![PostGIS](https://img.shields.io/badge/PostGIS-336791) ![FastAPI](https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white) ![React](https://img.shields.io/badge/React-20232A?logo=react&logoColor=61DAFB) ![Leaflet](https://img.shields.io/badge/Leaflet-199900?logo=leaflet&logoColor=white) ![Docker](https://img.shields.io/badge/Docker-2496ED?logo=docker&logoColor=white)

> 🎓 Team project for the **Databases** course (Wrocław University of Science and Technology, academic year 2026/2027)

A web app for finding bars in Wrocław that brings together **location, rating and drink prices** in one place. Prices are hard to compare today, since menus are often just photos or out of date. Bars come from **OpenStreetMap**, and ratings and prices are added by users. The project was built in four stages: scope, design, database with backend, and frontend with tests.

## 🙋 My contribution

- **Analysis and design**: scope, requirements, user stories, **ERD**, **BPMN** and **UML** diagrams
- **PostgreSQL + PostGIS database**: 8 tables in **3NF** with audit fields, **views** (bar statistics, current prices, top of the month), **functions** for submitting and confirming prices, transactions and advanced queries (spatial queries, window functions, HAVING)
- **FastAPI backend**: API for the map, ranking and user accounts

## ✨ App features

- **Map** of bars (Leaflet) with a price / rating toggle, plus bars **near** the user
- **Ranking** based on a rating weighted by vote count, with search, **top 3 of the month** and **favorites**
- **Price submission and confirmation**: a price nobody has confirmed for 90 days gets a "needs verification" label
- Browsing without an account (an account is only needed to add content), plus an **admin panel**

## 🖥️ Screens

The interface is in Polish; labels below are given in Polish with an English explanation.

- **Map** (start screen): bar markers showing the rating or the price of the selected drink ("brak danych", i.e. no data, when there is no price), a price / rating toggle with a drink list (500 ml draught beer by default), a "favorites only" filter and a location button.
- **Bar popup** (after clicking a marker or a name): rating and number of ratings, your own star rating, current prices with the "do weryfikacji" (needs verification) label, "Zgadza się" / "Inna cena" (correct / different price) buttons, price submission and a favorite star.
- **Lista** (list): ranking by weighted rating ("Najlepsze" / "Najgorsze", best / worst), a "Bez ocen" (not rated) section and search by name.
- **TOP**: the three most popular bars of the current month shown as stacks of beer mugs.
- **W pobliżu** (nearby): bars within a radius of the user's location, sorted by distance. Without location permission the app keeps working.
- **Nawigacja** (navigation): a walking or driving route to the selected bar. The starting point is your location, a bar or an address suggested by OpenStreetMap (Nominatim).
- **Konto** (account): sign-up, log-in and log-out.
- **Panel administratora** (admin panel, `admin` role only): adding, editing and disabling bars and drinks.

On phones the bar with the TOP, Nawigacja and Lista buttons sits at the bottom of the screen, and the same button opens and closes its panel. In portrait, navigation shows the route fields at the top of the map and the rest in a bottom sheet, and the bar popup closes by swiping its header down. The app works in both portrait and landscape.

## 🚀 Getting started from scratch

### Requirements

- Docker Desktop (Windows, macOS) or Docker Engine with Docker Compose (Linux) – PostgreSQL 18 + PostGIS database
- Python 3.11 or newer – backend
- Node.js 20.19+ or 22.12+ – frontend
- Internet access – map tiles, bar import, address search and route planning

Commands are given for Windows (`cmd`). On Linux and macOS use `cp` instead of `copy`, `python3` instead of `python`, and activate the environment with `source .venv/bin/activate`.

### 1. Database

In the repository root:

```
copy .env.example .env
docker compose up -d
docker compose exec db psql -U gdziewypije -d gdziewypije -v ON_ERROR_STOP=1 -f /db/01_schema.sql
docker compose exec db psql -U gdziewypije -d gdziewypije -v ON_ERROR_STOP=1 -f /db/02_seed.sql
docker compose exec db psql -U gdziewypije -d gdziewypije -v ON_ERROR_STOP=1 -f /db/03_testdata.sql
```

The last command loads test data (fictional bars around the Market Square, ratings and prices) and is optional. If `psql` reports a connection error right after `up -d`, the database is still starting – wait a few seconds. Details and reset: [`db/README.md`](db/README.md) (in Polish).

### 2. Backend

In the `backend/` directory:

```
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements-dev.txt
copy .env.example .env
```

In `backend/.env` set `DB_PASSWORD` (the same password as in `.env` in the repository root) and `JWT_SECRET` (a long random string, e.g. from `python -c "import secrets; print(secrets.token_hex(32))"`). Then:

```
uvicorn src.main:app --reload
```

The backend runs at http://127.0.0.1:8000, and http://127.0.0.1:8000/health returns `{"status": "ok"}`. All endpoints are described in Swagger: http://127.0.0.1:8000/docs. Details and common problems: [`backend/README.md`](backend/README.md) (in Polish).

### 3. Importing bars from OpenStreetMap (optional)

In the `backend/` directory, with the environment active:

```
python -m src.import_bars
```

It fetches about 150 bars and pubs in Wrocław from the Overpass API. Running it again does not duplicate bars, it only updates them.

After the import, in the root directory, add prices for 16 real bars from the `db/ceny_barow.csv` file. Without them, the imported bars show "brak danych" (no data):

```
docker compose exec db psql -U gdziewypije -d gdziewypije -v ON_ERROR_STOP=1 -f /db/05_prices.sql
```

### 4. Frontend

In a second terminal, in the `frontend/` directory:

```
npm install
npm run dev
```

The app runs at http://127.0.0.1:5173. Vite forwards `/api` requests to the backend on port 8000, so the backend has to be running. No `.env` file is needed (the defaults are in `frontend/.env.example`). Details and running on a phone: [`frontend/README.md`](frontend/README.md) (in Polish).

### 5. Admin account

Signing up in the app always creates a regular account. After creating an account, set the admin role in the database (replace `jan@test.pl` with your own e-mail):

```
docker compose exec db psql -U gdziewypije -d gdziewypije -c "UPDATE users SET role = 'admin' WHERE email = 'jan@test.pl'"
```

After refreshing the page, the account window shows a "Panel administratora" (admin panel) button.

## 🧪 Tests

- Backend: `pytest` in the `backend/` directory with the environment active (the tests need a running database with `01_schema.sql`).
- Frontend: `npm run lint` and `npm run build` in the `frontend/` directory.
- Playwright browser tests: `npm run test:e2e` in the `frontend/` directory. They are automated versions of TS.01 and TS.02, need a running backend with the test data, and the first run needs `npx playwright install chromium`. Details: [`frontend/README.md`](frontend/README.md#testy-playwright) (in Polish).
- Manual test scenarios (sign-up, ranking, rating, price submission and confirmation, favorites, nearby bars, top of the month, admin panel, drink prices on the map): [`docs/TESTY.md`](docs/TESTY.md) (in Polish).

## 📁 Repository structure

```
backend/   FastAPI app (API endpoints, OSM bar import, tests)
frontend/  React (Vite) + Leaflet app, Playwright tests
db/        SQL scripts: schema, seed data, test data
docs/      stage 1 and 2 reports, test scenarios
```

Project documentation and how transactions T1–T5 and queries Q1–Q3 map to the code: [`docs/README.md`](docs/README.md) (in Polish).

## 👥 Team

**Franciszek Pora** · Jakub Konieczko

---

Bar data: © OpenStreetMap contributors (ODbL license).
