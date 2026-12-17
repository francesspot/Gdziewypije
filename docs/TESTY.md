# Scenariusze testowe

Ręczne scenariusze testowe aplikacji (F-14). Sprawdzają przez interfejs, tak jak robi to użytkownik, wszystkie transakcje T1–T5 i zapytania Q1–Q3 z raportu etapu 2, panel administratora i ceny różnych napojów na mapie.

TS.01 (kroki 1–7) i TS.02 mają też wersje automatyczne w Playwright: `frontend/e2e/`, uruchomienie w [`frontend/README.md`](../frontend/README.md#testy-playwright).

## Przygotowanie

1. Baza utworzona od zera w bieżącym miesiącu (`docker compose down -v` i `docker compose up -d`, opis w [`README.md`](../README.md)), bo TS.07 liczy tylko zdarzenia z tego miesiąca. Oprócz danych testowych z `03_testdata.sql` baza ma prawdziwe bary z OSM i ceny z pliku `db/ceny_barow.csv`. Prawdziwe bary nie mają ocen i trafiają do sekcji „Bez ocen”, więc ranking i TOP się nie zmieniają. Widać je w wyszukiwarce (TS.02, krok 5), w panelu „W pobliżu” (TS.06) i na mapie w trybie cen (TS.09).
2. Działają backend (`http://127.0.0.1:8000`) i frontend (`http://127.0.0.1:5173`).
3. Scenariusze wykonuje się po kolei. TS.03–TS.05, TS.07 i TS.08 korzystają z kont z TS.01, a TS.02 zakłada świeże dane testowe, których TS.03 jeszcze nie zmienił. TS.07 zakłada, że konta nie mają ulubionych (TS.05 kończy się bez nich). TS.08 jest ostatni ze scenariuszy z kontami, bo zmienia rolę konta B i cenę piwa w Pod Ratuszem. TS.09 nie korzysta z tych danych.
4. Wokół Rynku jest dużo markerów prawdziwych barów, a Pod Ratuszem i Piwnica Kupiecka są 119 m od siebie, więc przy początkowym przybliżeniu markery się zasłaniają. Przed kliknięciem markera trzeba przybliżyć mapę (kółko myszy albo „+”). Bar można też otworzyć z Listy po nazwie.
5. Konta z `03_testdata.sql` mają zastępczy hash hasła, więc nie da się na nie zalogować. Wyjątkiem jest administrator `admin@gdziewypije.pl` z hasłem `admin1234`, ale scenariusze z niego nie korzystają, bo TS.08 sprawdza też nadanie roli. Scenariusze używają kont zakładanych w TS.01:

| Konto | E-mail | Hasło | Nazwa |
|---|---|---|---|
| A | `tester1@test.pl` | `haslo1234` | `Tester1` |
| B | `tester2@test.pl` | `haslo1234` | `Tester2` |

Ponowne przejście wymaga resetu bazy (`docker compose down -v` i `docker compose up -d`), bo konta już istnieją, a oceny, ceny, bary i napoje są zmienione.

Punkty użytkowników nie są widoczne w interfejsie, więc sprawdza się je w konsoli SQL:

```
docker compose exec db psql -U gdziewypije -d gdziewypije -c "SELECT u.email, p.display_name, p.points FROM users u JOIN user_profiles p ON p.user_id = u.id WHERE u.email LIKE 'tester%'"
```

## TS.01 Rejestracja i logowanie

Powiązanie: WB.04, WF.07, WF.08, WNF.02, WNF.03, HU.04, PU.01 (T1).

Warunek początkowy: nikt nie jest zalogowany (przycisk u góry mapy pokazuje „Zaloguj”).

| # | Krok | Oczekiwany wynik |
|---|---|---|
| 1 | Kliknąć „Zaloguj”, potem zakładkę „Rejestracja”. | Formularz z polami: E-mail, Hasło (min. 8 znaków), Nazwa użytkownika. |
| 2 | Wpisać e-mail `tester1@test.pl`, hasło `abc`, nazwę `A` i kliknąć „Załóż konto”. | Pod hasłem: „Hasło musi mieć co najmniej 8 znaków”. Pod nazwą: „Nazwa musi mieć co najmniej 2 znaki” (PU.01, 3b). Konto nie powstaje. |
| 3 | Poprawić hasło na `haslo1234`, nazwę na `Tester1` i kliknąć „Załóż konto”. Zmierzyć czas od kroku 1. | Okno się zamyka, a przycisk u góry mapy pokazuje „Tester1” (PU.01, 5). Całość trwa mniej niż minutę (WNF.03). |
| 4 | Kliknąć „Tester1”, potem „Wyloguj się”. | Przycisk znowu pokazuje „Zaloguj”. |
| 5 | Zarejestrować się ponownie na `tester1@test.pl` (dowolne poprawne hasło i nazwa). | Pod e-mailem: „Konto z tym adresem e-mail już istnieje” (PU.01, 3a). |
| 6 | Zakładka „Logowanie”: e-mail `tester1@test.pl`, hasło `zlehaslo1`, „Zaloguj się”. | Komunikat „Nieprawidłowy e-mail lub hasło”. |
| 7 | Zalogować się hasłem `haslo1234`. | Przycisk pokazuje „Tester1”. |
| 8 | Wylogować się i założyć konto B (`tester2@test.pl`, `haslo1234`, `Tester2`). Wylogować się. | Konto B powstaje, po wylogowaniu przycisk pokazuje „Zaloguj”. |
| 9 | W konsoli SQL: `SELECT email, password_hash FROM users WHERE email LIKE 'tester%';` | Dwa wiersze, a `password_hash` zaczyna się od `$argon2id$`, nie jest jawnym hasłem (WNF.02). |

## TS.02 Ranking i wyszukiwarka

Powiązanie: WB.03, WF.05, WF.06, WNF.04, HU.03, Q2.

Warunek początkowy: świeże dane testowe, nikt nie musi być zalogowany.

Ranking sortuje bary według oceny ważonej `(suma ocen + 5·3) / (liczba ocen + 5)` z widoku `v_bar_stats`. Lista pokazuje zwykłą średnią.

| # | Krok | Oczekiwany wynik |
|---|---|---|
| 1 | Otworzyć Listę (przycisk „Lista” na pasku narzędzi: na komputerze po lewej, na telefonie na dole ekranu). | Ranking „Najlepsze”: 1. Pod Ratuszem 4.6, 2. Bar Odrzański 4.5, 3. Zielony Kufel 4.0, 4. Daleka Przystań 4.5, 5. Piwnica Kupiecka 5.0, 6. Nocny Szlak 2.7. W sekcji „Bez ocen” jest Kameralna, obok prawdziwych barów bez ocen. |
| 2 | Porównać Piwnicę Kupiecką z Pod Ratuszem. | Piwnica Kupiecka ma jedną ocenę 5 i średnią 5.0, ale jest na 5. miejscu, poniżej Pod Ratuszem z ośmioma ocenami (HU.03). |
| 3 | Sprawdzić, czy na liście jest Zamknięty Lokal. | Nie ma go, bo jest wyłączony (`is_active = false`). |
| 4 | Kliknąć „Najgorsze”. | Odwrócona kolejność: Nocny Szlak na górze. Numery miejsc zostają takie same (6., 5., …, 1.). |
| 5 | Wrócić do „Najlepsze” i wpisać w wyszukiwarkę `pod`. | W rankingu zostaje tylko Pod Ratuszem z numerem 1. W sekcji „Bez ocen” są też prawdziwe bary z „pod” w nazwie (np. Pod Kuflem). |
| 6 | Wpisać `KUFEL` (wielkie litery). | Zostaje Zielony Kufel, bo wyszukiwarka nie rozróżnia wielkości liter. |
| 7 | Wpisać `xyz`. | Komunikat „Brak barów o takiej nazwie”. |
| 8 | Wyczyścić wyszukiwarkę i kliknąć nazwę „Pod Ratuszem”. | Otwiera się okienko baru z oceną 4.6 i liczbą „8 ocen”. |

## TS.03 Ocena baru

Powiązanie: WB.05, WF.09, WNF.04, HU.05, PU.04 (T4).

Warunek początkowy: wykonany TS.01, nikt nie jest zalogowany.

| # | Krok | Oczekiwany wynik |
|---|---|---|
| 1 | Otworzyć Listę, kliknąć „Kameralna” w sekcji „Bez ocen”. | Okienko baru: „brak ocen”, „0 ocen”. |
| 2 | Kliknąć czwartą gwiazdkę w „Twoja ocena”. | Otwiera się okno logowania, a ocena się nie zapisuje (ocenia tylko zalogowany). |
| 3 | Zalogować się kontem A, otworzyć Kameralną i kliknąć czwartą gwiazdkę. | Cztery gwiazdki są zaznaczone, a okienko pokazuje 4.0 i „1 ocena”. |
| 4 | Spojrzeć na Listę. | Kameralna zniknęła z „Bez ocen” i jest w rankingu na 6. miejscu (ocena ważona 3,17), przed Nocnym Szlakiem (WNF.04). |
| 5 | W okienku Kameralnej kliknąć drugą gwiazdkę. | Dwie gwiazdki są zaznaczone, okienko pokazuje 2.0, a liczba ocen zostaje „1 ocena”, bo nowa ocena zastąpiła starą (PU.04, 2a). |
| 6 | Spojrzeć na Listę. | Kameralna spadła na ostatnie, 7. miejsce (ocena ważona 2,83), poniżej Nocnego Szlaku (2,88). |
| 7 | Wylogować się. | — |

## TS.04 Zgłoszenie i potwierdzenie ceny

Powiązanie: WB.06, WB.07, WF.04, WF.10–WF.13, HU.06, HU.07, PU.02 (T2), PU.03 (T3). Krok 6 sprawdza zmianę względem PU.03 opisaną w [`README.md`](README.md#zmiany-względem-raportów).

Warunek początkowy: wykonany TS.01, nikt nie jest zalogowany.

| # | Krok | Oczekiwany wynik |
|---|---|---|
| 1 | Przełączyć mapę na ceny (przycisk „$”, ceny piwa lanego 500 ml) i kliknąć marker Kameralnej. | Marker pokazuje „brak danych”, a okienko „Brak danych. Możesz dodać pierwszą cenę poniżej.” (WF.04). |
| 2 | Kliknąć „Zgłoś cenę”, wybrać „Piwo lane 500 ml”, wpisać `14,50` i kliknąć „Zapisz cenę”. | Otwiera się okno logowania, a cena się nie zapisuje (PU.02, 1a). |
| 3 | Zalogować się kontem A, w okienku Kameralnej otworzyć formularz ceny (jeśli się zamknął), wybrać „Piwo lane 500 ml”, wpisać `0` i kliknąć „Zapisz cenę”. | Pod ceną: „Cena musi być większa od 0”. Nic się nie zapisuje (PU.02, 3a, WF.11). |
| 4 | Zmienić cenę na `14,50` i kliknąć „Zapisz cenę”. | Komunikat „Cena zapisana (+5 pkt)”, a na liście cen w okienku „Piwo lane 500 ml” z kwotą „14,50 zł”. Marker Kameralnej w trybie cen pokazuje „14,50 zł” (PU.02, 5). |
| 5 | Sprawdzić punkty w konsoli SQL (zapytanie z sekcji „Przygotowanie”). | `tester1@test.pl`: 5 punktów (T2). |
| 6 | Przy cenie piwa w Kameralnej kliknąć „Zgadza się” (konto A jest autorem tej ceny). | Błąd „Nie można potwierdzić własnej ceny”, a konto A dalej ma 5 punktów, bo zgłoszenie liczy się jako potwierdzenie autora. |
| 7 | Wylogować się, zalogować kontem B, otworzyć Kameralną i przy cenie piwa kliknąć „Zgadza się”. | Komunikat „Cena potwierdzona (+1 pkt)” (PU.03, 3). |
| 8 | Kliknąć „Zgadza się” jeszcze raz. | Błąd „Ta cena została już potwierdzona z tego konta” (PU.03, 2a). |
| 9 | Otworzyć Zielony Kufel. | Przy cenie „Piwo lane 500 ml” (11,00 zł) jest etykieta „do weryfikacji”, bo cena nie ma potwierdzenia od 120 dni (WF.13). |
| 10 | Przy tej cenie kliknąć „Zgadza się”. | Komunikat „Cena potwierdzona (+1 pkt)”, a etykieta „do weryfikacji” znika (PU.03, 4). |
| 11 | Sprawdzić punkty w konsoli SQL. | `tester1@test.pl`: 5, `tester2@test.pl`: 2 (T3). |
| 12 | Wylogować się, zalogować kontem A, otworzyć Kameralną i przy cenie piwa kliknąć „Inna cena”. | Komunikat „Zapisano zgłoszenie zmiany ceny. Podaj nową cenę poniżej.”, a formularz ma już wybrane „Piwo lane 500 ml” (PU.03, 2b). Konto B nie mogłoby tego zrobić, bo zareagowało na tę cenę w kroku 7 (jedna reakcja na cenę na osobę), a autorowi zgłoszenie zmiany wolno. |
| 13 | Wpisać `15,00` i kliknąć „Zapisz cenę”. | „Cena zapisana (+5 pkt)”, okienko i marker pokazują 15,00 zł, bo aktualna cena to najnowszy wpis. Konto A ma teraz 10 punktów, konto B dalej 2. |
| 14 | Wylogować się. | — |

## TS.05 Ulubione

Powiązanie: WB.08, WF.14, WF.15, HU.08 (T5).

Warunek początkowy: wykonany TS.01, nikt nie jest zalogowany, konta A i B nie mają ulubionych.

| # | Krok | Oczekiwany wynik |
|---|---|---|
| 1 | Otworzyć Listę i kliknąć gwiazdkę przed nazwą „Pod Ratuszem”. | Otwiera się okno logowania, a gwiazdka zostaje pusta (ulubione ma tylko zalogowany). |
| 2 | Zamknąć okno logowania i Listę, a potem kliknąć na mapie przycisk z gwiazdką „Tylko ulubione” (obok przełącznika cena / ocena). | Otwiera się okno logowania, a mapa dalej pokazuje wszystkie bary. |
| 3 | Zalogować się kontem A, otworzyć Listę i kliknąć gwiazdki przy „Pod Ratuszem” i „Piwnica Kupiecka”. | Obie gwiazdki są wypełnione (WF.14). |
| 4 | Zamknąć Listę i kliknąć „Tylko ulubione”. | Przycisk jest wciśnięty, a na mapie zostają tylko markery Pod Ratuszem i Piwnicy Kupieckiej (WF.15). |
| 5 | Kliknąć marker Pod Ratuszem, a w nagłówku okienka baru kliknąć gwiazdkę. | Gwiazdka w okienku jest pusta, a marker Pod Ratuszem znika z mapy. Zostaje tylko Piwnica Kupiecka. |
| 6 | Zamknąć okienko baru i wylogować się. | Przycisk „Tylko ulubione” nie jest wciśnięty, a mapa pokazuje wszystkie bary, bo gość nie ma ulubionych. |
| 7 | Zalogować się kontem B. | Przycisk znowu jest wciśnięty, ale B nie ma ulubionych: na mapie nie ma markerów barów, jest komunikat „Brak ulubionych barów”. |
| 8 | Wylogować się i zalogować kontem A. | Na mapie jest tylko marker Piwnicy Kupieckiej, bo ulubione należą do konta. |
| 9 | Odświeżyć stronę (F5) i otworzyć Listę. | Konto A dalej jest zalogowane, a filtr jest wyłączony (nie jest zapamiętywany). Na Liście wypełniona jest tylko gwiazdka przy Piwnicy Kupieckiej, bo ulubione są zapisane w bazie. |
| 10 | W konsoli SQL: `SELECT u.email, b.name FROM favorites f JOIN users u ON u.id = f.user_id JOIN bars b ON b.id = f.bar_id WHERE u.email LIKE 'tester%';` | Jeden wiersz: `tester1@test.pl`, `Piwnica Kupiecka`. Pod Ratuszem nie ma w tabeli, bo usunięcie z ulubionych kasuje wiersz, zamiast ustawiać `is_active` (T5). |
| 11 | Kliknąć gwiazdkę przy Piwnicy Kupieckiej i wylogować się. | Gwiazdka jest pusta, a konta A i B znowu nie mają ulubionych. |

## TS.06 Bary w pobliżu

Powiązanie: WB.10, WF.17, WNF.05, HU.10, Q1.

Warunek początkowy: przeglądarka Chrome (lub Edge), strona nie ma jeszcze zgody na lokalizację, nikt nie musi być zalogowany.

Lokalizację ustawia się w narzędziach deweloperskich, żeby wyniki nie zależały od miejsca, w którym siedzi tester. Panel „W pobliżu” pokazuje też prawdziwe bary (z OSM i z pliku cen), a bary testowe mają w nim te same odległości i kolejność względem siebie.

| # | Krok | Oczekiwany wynik |
|---|---|---|
| 1 | Otworzyć narzędzia deweloperskie (F12) → ⋮ → More tools → Sensors. W polu Location wybrać „Other…” i wpisać szerokość `51.11` i długość `17.032` (Rynek, przy barze Pod Ratuszem). | — |
| 2 | Kliknąć na mapie przycisk z celownikiem „Pokaż swoją lokalizację” (pod przyciskami + i −), a w pytaniu przeglądarki o lokalizację odmówić. | Komunikat „Bez zgody na lokalizację mapa działa dalej.”. Na mapie nie ma znacznika lokalizacji, nie otwiera się panel „W pobliżu” (WNF.05). |
| 3 | Kliknąć marker Pod Ratuszem, potem otworzyć Listę. | Okienko baru i Lista działają normalnie. Na Liście nie ma odległości przy barach. |
| 4 | Kliknąć ikonę po lewej stronie paska adresu, zezwolić stronie na lokalizację i odświeżyć stronę (F5). | — |
| 5 | Kliknąć przycisk lokalizacji (jeśli przeglądarka zapyta o zgodę, zezwolić). | Mapa przybliża się do Rynku i pokazuje strzałkę lokalizacji. Otwiera się panel „W pobliżu” z barami w promieniu 2 km, od najbliższego. Bary testowe są w nim w tej kolejności: Pod Ratuszem 0 m, Piwnica Kupiecka 119 m, Zielony Kufel 306 m, Nocny Szlak 668 m, Kameralna 741 m, Bar Odrzański 1,1 km (Q1, WF.17). |
| 6 | Sprawdzić, czy w panelu „W pobliżu” są Daleka Przystań i Zamknięty Lokal. | Nie ma ich. Daleka Przystań jest około 4 km od Rynku, poza promieniem. Zamknięty Lokal jest tylko 131 m od Rynku, ale jest wyłączony (`is_active = false`). |
| 7 | Kliknąć „Kameralna” w panelu „W pobliżu”. | Otwiera się okienko baru Kameralna. |
| 8 | Otworzyć Listę. | Przy każdym barze jest odległość od lokalizacji, taka sama jak w panelu „W pobliżu” (np. Zielony Kufel 306 m, Kameralna 741 m). Daleka Przystań, której nie ma w panelu, ma 4,0 km. |
| 9 | Zamknąć Listę. W Sensors zmienić lokalizację na szerokość `51` i długość `17` (poza Wrocławiem) i kliknąć przycisk lokalizacji. | Mapa przesuwa się poza Wrocław, a panel „W pobliżu” pokazuje „Brak barów w pobliżu”. |
| 10 | Zamknąć panel „W pobliżu”, a w Sensors ustawić Location z powrotem na „No override”. | — |

## TS.07 Top 3 miesiąca

Powiązanie: WB.09, WF.16, WNF.04, HU.09, Q3.

Warunek początkowy: wykonany TS.01, konta A i B nie mają ulubionych (TS.05 kończy się bez nich), nikt nie jest zalogowany. Dane testowe wgrane w bieżącym miesiącu, bo ich oceny i ulubione mają datę wgrania. Po wgraniu w poprzednim miesiącu żaden bar nie ma zdarzeń z tego miesiąca i TOP pokazuje „Brak barów w tym miesiącu”.

TOP liczy zdarzenia z bieżącego miesiąca: dodane lub zmienione oceny i dodania do ulubionych. Bar musi mieć co najmniej 3 zdarzenia, a przy remisie wyżej jest bar z wyższą średnią oceną (widok `v_top_month`).

| # | Krok | Oczekiwany wynik |
|---|---|---|
| 1 | Kliknąć „TOP” na pasku narzędzi (ikona podium). | Trzy stosy kufli: w środku Pod Ratuszem 4.6 (5 kufli), po lewej Bar Odrzański 4.5 (4 kufle), po prawej Zielony Kufel 4.0 (2 kufle) (WF.16). |
| 2 | W konsoli SQL: `SELECT name, activity, avg_rating FROM v_top_month;` | Cztery wiersze: Pod Ratuszem 11 4.63, Bar Odrzański 6 4.50, Zielony Kufel 3 4.00, Nocny Szlak 3 2.67. TOP pokazuje pierwsze trzy (Q3, `LIMIT 3`). |
| 3 | Porównać Zielony Kufel z Nocnym Szlakiem. | Oba bary mają po 3 zdarzenia, a Zielony Kufel jest w TOP, bo ma wyższą średnią (4.0 wobec 2.7). |
| 4 | Sprawdzić, czy w wyniku z kroku 2 są Piwnica Kupiecka i Daleka Przystań. | Nie ma ich, bo mają mniej niż 3 zdarzenia (1 i 2). Zielony Kufel ma 5 ocen, ale liczą się tylko 3 z tego miesiąca, bo 2 są sprzed dwóch miesięcy (HU.09: ranking liczony od nowa co miesiąc). |
| 5 | Zalogować się kontem A, otworzyć Listę i kliknąć gwiazdkę przy „Nocny Szlak”. Kliknąć „TOP” na pasku narzędzi. | Po prawej jest teraz Nocny Szlak 2.7, bo ma 4 zdarzenia, a Zielony Kufel 3. TOP zmienia się od razu, bez przeładowania strony (WNF.04). |
| 6 | Kliknąć „Lista” na pasku narzędzi i usunąć Nocny Szlak z ulubionych (gwiazdka). Wrócić do TOP. | Po prawej znowu jest Zielony Kufel 4.0. |
| 7 | Wylogować się. | — |

## TS.08 Panel administratora

Powiązanie: WB.11, WF.18, WNF.06, HU.11, diagram stanów ceny (etap 2).

Warunek początkowy: wykonany TS.01, nikt nie jest zalogowany, działa Swagger (`http://127.0.0.1:8000/docs`).

| # | Krok | Oczekiwany wynik |
|---|---|---|
| 1 | Zalogować się kontem A i kliknąć „Tester1”. Zamknąć okno konta i otworzyć okienko baru Pod Ratuszem. | W oknie konta nie ma przycisku „Panel administratora”, a przy cenach w okienku baru nie ma przycisku „wyłącz” (WNF.06). |
| 2 | W Swaggerze: `POST /auth/login` z e-mailem `tester1@test.pl` i hasłem `haslo1234`, skopiować `access_token`, wkleić go po kliknięciu „Authorize” i wywołać `GET /admin/bars`. | Odpowiedź 403 z `"detail": "Brak uprawnień administratora"`. Backend sprawdza rolę niezależnie od interfejsu (WNF.06). |
| 3 | Wylogować się w aplikacji. W konsoli SQL: `UPDATE users SET role = 'admin' WHERE email = 'tester2@test.pl';` | `UPDATE 1`. |
| 4 | Zalogować się kontem B, kliknąć „Tester2”, potem „Panel administratora”. | Otwiera się panel z zakładkami „Bary” i „Napoje”. Na liście barów jest Zamknięty Lokal z dopiskiem „wyłączony”. |
| 5 | Kliknąć „Dodaj bar” i od razu „Zapisz”. | Pod polami: „Podaj nazwę”, „Podaj liczbę od -90 do 90” i „Podaj liczbę od -180 do 180”. Bar nie powstaje. |
| 6 | Wpisać nazwę `Bar Testowy`, adres `ul. Testowa 1`, szerokość `51,1085`, długość `17,03` i kliknąć „Zapisz”. | Na liście jest Bar Testowy z adresem „ul. Testowa 1”. Po zamknięciu panelu na mapie jest jego marker z oceną „–”, a na Liście jest w sekcji „Bez ocen”. |
| 7 | W panelu kliknąć „Edytuj” przy Bar Testowy, zmienić nazwę na `Bar Próbny` i kliknąć „Zapisz”. | Na liście jest Bar Próbny zamiast Baru Testowego. Na mapie i Liście też jest nowa nazwa. |
| 8 | Kliknąć „Wyłącz” przy Bar Próbny i zamknąć panel. | W panelu bar ma dopisek „wyłączony” i przycisk „Włącz”. Na mapie i Liście go nie ma. |
| 9 | W konsoli SQL: `SELECT name, is_active FROM bars WHERE name = 'Bar Próbny';` | Jeden wiersz z `is_active = f`: bar jest wyłączony, a nie usunięty. |
| 10 | Otworzyć panel, kliknąć „Włącz” przy Bar Próbny i zamknąć panel. | Bar Próbny wraca na mapę i do sekcji „Bez ocen” na Liście. |
| 11 | W panelu przejść do zakładki „Napoje”, kliknąć „Dodaj napój”, wpisać nazwę `Piwo lane`, pojemność `0` i kliknąć „Zapisz”. | Pod pojemnością: „Podaj pojemność w ml jako dodatnią liczbę całkowitą”. |
| 12 | Zmienić pojemność na `500` i kliknąć „Zapisz”. | Pod formularzem: „Napój o tej nazwie i pojemności już istnieje” (409, `UNIQUE (name, volume_ml)`). |
| 13 | Zmienić nazwę na `Piwo pszeniczne` i kliknąć „Zapisz”. | Na liście napojów jest „Piwo pszeniczne 500 ml” z kategorią „piwo”. |
| 14 | Zamknąć panel, otworzyć okienko Kameralnej, kliknąć „Zgłoś cenę” i rozwinąć listę napojów. | Na liście jest „Piwo pszeniczne 500 ml”. |
| 15 | Kliknąć „anuluj” w formularzu ceny. W zakładce „Napoje” panelu wyłączyć Piwo pszeniczne („Wyłącz”) i zamknąć panel. Otworzyć formularz ceny w Kameralnej jeszcze raz. | Napój ma w panelu dopisek „wyłączony”, a w formularzu ceny go nie ma. |
| 16 | Otworzyć okienko Pod Ratuszem. | Przy każdej cenie jest przycisk „wyłącz”. Piwo lane 500 ml kosztuje 14,00 zł. |
| 17 | Kliknąć „wyłącz” przy Piwie lanym 500 ml i potwierdzić w oknie przeglądarki „Wyłączyć cenę: Piwo lane 500 ml, 14,00 zł?”. | Komunikat „Cena wyłączona”. Piwo lane 500 ml kosztuje teraz 12,00 zł i ma etykietę „do weryfikacji”, bo aktualna stała się poprzednia cena z historii, potwierdzona 120 dni temu. Marker Pod Ratuszem w trybie cen (przycisk „$”) pokazuje 12,00 zł. |
| 18 | Wylogować się. | — |

## TS.09 Ceny różnych napojów na mapie

Powiązanie: WB.02, WF.03, WF.04, HU.02.

Warunek początkowy: dane startowe bazy, nikt nie musi być zalogowany. Ceny mają też prawdziwe bary z pliku cen, więc oczekiwane wyniki dotyczą barów testowych, a przy prawdziwych podane są przykłady. Scenariusz korzysta z cen, których inne scenariusze nie zmieniają, więc można go wykonać w dowolnym momencie.

| # | Krok | Oczekiwany wynik |
|---|---|---|
| 1 | Przybliżyć mapę na okolice Rynku i kliknąć „$” w przełączniku ocena / cena. | Pod przełącznikiem pojawia się lista napojów z wybranym „Piwo lane 500 ml”. Marker Piwnicy Kupieckiej pokazuje 13,00 zł, a Nocnego Szlaku „brak danych”. |
| 2 | Wybrać z listy „Mojito 300 ml”. | Marker Pod Ratuszem pokazuje 28,00 zł, a pozostałe bary testowe „brak danych” (WF.04). Z prawdziwych barów cenę Mojito mają np. Setka (28,00 zł) i El Cubano (38,00 zł). |
| 3 | Wybrać „Aperol Spritz 300 ml”. | Piwnica Kupiecka pokazuje 30,00 zł, a pozostałe bary „brak danych”. |
| 4 | Wybrać „Wino czerwone 150 ml”. | Bar Odrzański pokazuje 16,00 zł, a pozostałe bary testowe „brak danych”. Z prawdziwych barów cenę wina mają El Cubano (30,00 zł) i SiSi Wrocław (37,00 zł). |
| 5 | Kliknąć gwiazdkę w przełączniku. | Lista napojów znika, a markery pokazują oceny. |
| 6 | Kliknąć „$”. | Lista wraca z wybranym „Wino czerwone 150 ml”, a Bar Odrzański znowu pokazuje 16,00 zł. Wybór napoju zostaje do odświeżenia strony. |
| 7 | Rozwinąć listę napojów. | Są wszystkie aktywne napoje z katalogu: 17 z `02_seed.sql`. Po TS.08 nie ma wśród nich wyłączonego Piwa pszenicznego. |

## Wyniki

Po przejściu scenariusza dopisuje się wiersz. W „Uwagach” zapisuje się, który krok się nie zgadzał i co było zamiast oczekiwanego wyniku.

| Data | Scenariusz | Kto | Przeglądarka / urządzenie | Wynik | Uwagi |
|---|---|---|---|---|---|
| 2026-12-06 | TS.01 | Claude (skrypt w przeglądarce) | Chrome headless, 1280×800 | OK (9/9) | Świeży klon repozytorium i baza od zera według `README.md`, z `03_testdata.sql` i importem OSM. Czas rejestracji mierzony skryptem, więc kryterium „poniżej minuty” sprawdza się ręcznie. |
| 2026-12-06 | TS.02 | Claude (skrypt w przeglądarce) | Chrome headless, 1280×800 | OK (8/8) | Po imporcie OSM fraza `pod` znajduje w „Bez ocen” także Pod Kuflem, Pub Pod Trzema Miotłami i Tawernę pod Kilem; opis kroku 5 uzupełniony. |
| 2026-12-06 | TS.03 | Claude (skrypt w przeglądarce) | Chrome headless, 1280×800 | OK (7/7) | — |
| 2026-12-06 | TS.04 | Claude (skrypt w przeglądarce) | Chrome headless, 1280×800 | OK (14/14) | Pierwsza wersja kroków 12–13 (zmiana ceny przez konto B) kończyła się błędem 409, bo B zareagowało na tę cenę w kroku 7. Kroki poprawione na konto A i przejście powtórzone na świeżej bazie. |
| 2026-12-14 | TS.05 | Claude (skrypt Playwright) | Chromium (Playwright 1.66), 1280×800 | OK (11/11) | Świeże dane testowe bez importu OSM, konta A i B założone przez API. Marker Pod Ratuszem był zasłonięty przez Piwnicę Kupiecką, więc przed kliknięciem mapa została przybliżona; uwaga dopisana w „Przygotowaniu”. |
| 2026-12-14 | TS.06 | Claude (skrypt Playwright) | Chromium (Playwright 1.66), 1280×800 | OK (10/10) | Lokalizacja i odmowa zgody ustawione przez Playwright (geolokalizacja i uprawnienia przeglądarki) zamiast panelu Sensors. |
| 2026-12-14 | TS.07 | Claude (skrypt Playwright) | Chromium (Playwright 1.66), 1280×800 | OK (7/7) | Pierwsza wersja kroków 5–6 kazała kliknąć „TOP” i „Lista” w nagłówkach paneli, które są widoczne tylko przy szerokości 641–1024 px. Kroki poprawione na pasek narzędzi i przejście powtórzone. |
| 2026-12-14 | TS.08 | Claude (skrypt Playwright) | Chromium (Playwright 1.66), 1280×800 | OK (18/18) | Krok 2 wykonany bezpośrednim żądaniem do API (to samo żądanie co w Swaggerze). |
| 2026-12-14 | TS.01 | Claude (skrypt Playwright) | Chromium (Playwright 1.66), 1280×800 | OK (9/9) | Pełne przejście TS.01–TS.09 po kolei na bazie od zera (`docker compose down -v` i `up -d`: dane testowe, bary z OSM i ceny z pliku). Czas rejestracji mierzony skryptem, więc kryterium „poniżej minuty” sprawdza się ręcznie. |
| 2026-12-14 | TS.02 | Claude (skrypt Playwright) | Chromium (Playwright 1.66), 1280×800 | OK (8/8) | Ranking bez zmian mimo prawdziwych barów w bazie; `pod` znajduje w „Bez ocen” m.in. Pod Kuflem. |
| 2026-12-14 | TS.03 | Claude (skrypt Playwright) | Chromium (Playwright 1.66), 1280×800 | OK (7/7) | Pierwsze podejście przerwał w kroku 4 błąd skryptu (drugie kliknięcie „Lista” zamknęło otwartą listę). Po poprawce skryptu i resecie bazy przejście powtórzone od TS.01. |
| 2026-12-14 | TS.04 | Claude (skrypt Playwright) | Chromium (Playwright 1.66), 1280×800 | OK (14/14) | Markery przy Rynku się nakładają, więc przed kliknięciem markera mapa była przybliżana (punkt 4 „Przygotowania”). |
| 2026-12-14 | TS.05 | Claude (skrypt Playwright) | Chromium (Playwright 1.66), 1280×800 | OK (11/11) | — |
| 2026-12-14 | TS.06 | Claude (skrypt Playwright) | Chromium (Playwright 1.66), 1280×800 | OK (10/10) | Lokalizacja i odmowa zgody ustawione przez Playwright zamiast panelu Sensors. Bary testowe są w panelu „W pobliżu” w oczekiwanej kolejności, między prawdziwymi barami. |
| 2026-12-14 | TS.07 | Claude (skrypt Playwright) | Chromium (Playwright 1.66), 1280×800 | OK (7/7) | Kroki 2–4 sprawdzone jednym zapytaniem do `v_top_month`. |
| 2026-12-14 | TS.08 | Claude (skrypt Playwright) | Chromium (Playwright 1.66), 1280×800 | OK (18/18) | Krok 2 wykonany bezpośrednim żądaniem do API (to samo żądanie co w Swaggerze). |
| 2026-12-14 | TS.09 | Claude (skrypt Playwright) | Chromium (Playwright 1.66), 1280×800 | OK (7/7) | Oprócz barów testowych sprawdzone przykładowe ceny prawdziwych barów: Setka, El Cubano i SiSi Wrocław. |
