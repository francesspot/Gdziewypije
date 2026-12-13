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
| `MapScreen` | Mapa z markerami, przełącznik cena / ocena, filtr ulubionych, lokalizacja i trasa |
| `BarPopup`, `RatingStars`, `FavoriteStar`, `PriceReportForm` | Okienko baru: ocena, ceny, potwierdzanie i zgłaszanie ceny, ulubione |
| `LeftToolRail` | Pasek z przyciskami Nawigacja, Lista i TOP: na komputerze po lewej, na telefonie na dole z podpisami |
| `ListPanel` | Ranking z wyszukiwarką i sekcją „Bez ocen” |
| `TopPanel`, `BeerStackColumn`, `BeerMugIcon` | TOP miesiąca jako stosy kufli |
| `NearbyList` | Bary w pobliżu posortowane po odległości |
| `NavigationPanel` | Wyznaczanie trasy do baru; na telefonie w pionie karta z polami u góry i panel wysuwany od dołu |
| `AccountPanel`, `LoginForm`, `RegisterForm`, `FormField` | Konto: logowanie, rejestracja, wylogowanie |
| `AdminPanel`, `AdminBars`, `AdminBarForm`, `AdminDrinks`, `AdminDrinkForm` | Panel administratora |
| `CloseArrow`, `icons/` | Ikony SVG |
