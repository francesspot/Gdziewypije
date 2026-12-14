# Frontend

Aplikacja React (Vite) z mapą Leaflet. Sam React z hookami, bez bibliotek do stanu. Wszystkie wywołania backendu są w jednym pliku `src/api.js`. Opis ekranów i uruchomienie całego projektu: [`README.md`](../README.md).

## Wymagania

- Node.js 20.19+ lub 22.12+
- Działający backend na http://127.0.0.1:8000 (uruchomienie: [`backend/README.md`](../backend/README.md))

## Komendy

W katalogu `frontend/`:

```
npm install
npm run dev       # serwer deweloperski: http://127.0.0.1:5173
npm run build     # wersja produkcyjna w dist/
npm run preview   # podgląd wersji z dist/
npm run lint      # oxlint
npm run test:e2e  # testy Playwright (opis niżej)
```

## Połączenie z backendem

Frontend wysyła żądania na `/api/...`, a serwer Vite przekazuje je do backendu na `http://127.0.0.1:8000` bez prefiksu `/api` (proxy w `vite.config.js`). Przeglądarka rozmawia więc tylko z jednym adresem i backend nie potrzebuje ustawień CORS.

Tak samo działa drugie proxy: `/nominatim/...` → `https://nominatim.openstreetmap.org` dla podpowiedzi adresów w nawigacji. Przez proxy żądania mają wymagany przez Nominatim nagłówek `User-Agent` i nie trafiają na ograniczenia CORS.

Adres API można zmienić zmienną `VITE_API_BASE_URL` w `frontend/.env` (wzór w `.env.example`). Bez pliku `.env` używane jest `/api`.

## Uruchomienie na telefonie

```
npm run dev -- --host
```

Vite wypisuje adresy w sieci lokalnej („Network”). Na telefonie podłączonym do tej samej sieci Wi-Fi otwiera się adres karty Wi-Fi, np. `http://192.168.1.10:5173`. Backend może dalej działać na `127.0.0.1`, bo żądania idą przez proxy Vite.

- Zapora Windows przy sieci z profilem „Publiczna” blokuje połączenia przychodzące. Trzeba zezwolić Node.js na dostęp albo zmienić profil sieci na „Prywatna”.
- Przeglądarki udostępniają lokalizację tylko przez HTTPS albo na `localhost`, więc pod adresem `http://192.168...` przycisk lokalizacji pokazuje komunikat, a reszta aplikacji działa. Lokalizację na Androidzie można sprawdzić przez USB: w Chrome na komputerze `chrome://inspect#devices` → Port forwarding `5173` → `localhost:5173`, zwykłe `npm run dev` i na telefonie `http://localhost:5173`.

## Testy Playwright

Katalog `e2e/` zawiera automatyczne wersje scenariuszy TS.01 (rejestracja i logowanie, kroki 1–7) i TS.02 (ranking i wyszukiwarka) z [`docs/TESTY.md`](../docs/TESTY.md). Test klika w aplikacji w przeglądarce Chromium tak jak użytkownik.

Przed pierwszym uruchomieniem trzeba jednorazowo pobrać przeglądarkę:

```
npx playwright install chromium
```

Uruchomienie:

```
npm run test:e2e
```

- Backend musi działać, a baza mieć świeże dane startowe (`docker compose down -v` i `docker compose up -d`), tak jak w ręcznym TS.02. Prawdziwe bary z OSM i z pliku cen nie przeszkadzają, bo nie mają ocen.
- Frontend uruchamia się sam (`webServer` w `playwright.config.js`). Jeśli `npm run dev` już działa, Playwright go używa.
- TS.01 przy każdym uruchomieniu zakłada nowe konto `e2e-<czas>@test.pl`, a TS.02 tylko czyta dane, więc testy da się powtarzać bez resetu bazy.
- Przy błędzie zrzut ekranu i zapis przebiegu testu są w `test-results/`. Zapis otwiera `npx playwright show-trace <ścieżka do trace.zip>`.

## Struktura `src/`

| Plik | Zawartość |
|---|---|
| `main.jsx` | Punkt wejścia: style globalne i komponent `App` |
| `App.jsx` | Stan całej aplikacji: zalogowany użytkownik, otwarte panele, wybrany bar, ulubione, trasa. Obsługa oceny, cen i ulubionych z odesłaniem do logowania |
| `api.js` | Wszystkie wywołania backendu, sesja w `localStorage` i zamiana błędów API na komunikaty (`detail` jako tekst albo lista pól przy 422) |
| `globals.css` | Zmienne motywu: kolory, czcionki, odstępy |
| `index.css` | Reset stylów strony |
| `App.css` | Style wszystkich komponentów, na końcu reguły dla telefonu |
| `drinkCategories.js` | Polskie nazwy kategorii napojów z tabeli `drinks` |
| `topPodium.js` | Liczba kufli dla miejsc w TOP |
| `geoDistance.js` | Odległość między dwoma punktami na elipsoidzie WGS84 (jak `ST_Distance` w PostGIS) i jej zapis w m / km |
| `fetchOsrmRoute.js` | Trasa pieszo lub samochodem z publicznych serwerów OSRM |
| `fetchGeocode.js` | Podpowiedzi adresów z Nominatim (przez proxy `/nominatim`) |
| `useSheetDrag.js` | Hook do przeciągania panelu w pionie palcem: zwijanie nawigacji i zamykanie okienka baru na telefonie |

Komponenty w `src/components/`:

| Komponent | Ekran |
|---|---|
| `MapScreen` | Mapa z markerami, przełącznik cena / ocena z wyborem napoju, filtr ulubionych, lokalizacja i trasa |
| `BarPopup`, `RatingStars`, `FavoriteStar`, `PriceReportForm` | Okienko baru: ocena, ceny, potwierdzanie i zgłaszanie ceny, ulubione |
| `LeftToolRail` | Pasek z przyciskami Nawigacja, Lista i TOP: na komputerze po lewej, na telefonie na dole z podpisami |
| `ListPanel` | Ranking z wyszukiwarką i sekcją „Bez ocen” |
| `TopPanel`, `BeerStackColumn`, `BeerMugIcon` | TOP miesiąca jako stosy kufli |
| `NearbyList` | Bary w pobliżu posortowane po odległości |
| `NavigationPanel` | Wyznaczanie trasy do baru; na telefonie w pionie karta z polami u góry i panel wysuwany od dołu |
| `AccountPanel`, `LoginForm`, `RegisterForm`, `FormField` | Konto: logowanie, rejestracja, wylogowanie |
| `AdminPanel`, `AdminBars`, `AdminBarForm`, `AdminDrinks`, `AdminDrinkForm` | Panel administratora |
| `CloseArrow`, `icons/` | Ikony SVG |
