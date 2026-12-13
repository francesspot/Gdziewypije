import { expect, test } from '@playwright/test'

// TS.02 Ranking i wyszukiwarka z docs/TESTY.md, kroki 1–8.
// Tak jak scenariusz ręczny zakłada świeże dane testowe, których TS.03 jeszcze nie zmienił.
// Test tylko czyta dane, więc można go uruchamiać wiele razy.

// Kolejność według oceny ważonej z v_bar_stats; obok zwykła średnia, którą pokazuje Lista
const RANKING = [
  { rank: '1.', name: 'Pod Ratuszem', rating: '4.6' },
  { rank: '2.', name: 'Bar Odrzański', rating: '4.5' },
  { rank: '3.', name: 'Zielony Kufel', rating: '4.0' },
  { rank: '4.', name: 'Daleka Przystań', rating: '4.5' },
  { rank: '5.', name: 'Piwnica Kupiecka', rating: '5.0' },
  { rank: '6.', name: 'Nocny Szlak', rating: '2.7' },
]

test('TS.02 Ranking i wyszukiwarka', async ({ page }) => {
  const list = page.getByRole('complementary', { name: 'Lista barów' })
  // Pierwsza sekcja Listy to ranking, druga (pod nagłówkiem „Bez ocen”) to bary bez ocen
  const ranking = list.locator('.bar-list-section').first()
  const search = list.getByRole('searchbox', { name: 'Wyszukaj' })

  await page.goto('/')

  // Krok 1: ranking „Najlepsze” i Kameralna w sekcji „Bez ocen”
  await page.getByRole('button', { name: 'Lista', exact: true }).click()
  await expect(ranking.locator('.bar-rank')).toHaveText(RANKING.map((bar) => bar.rank))
  await expect(ranking.locator('.bar-name')).toHaveText(RANKING.map((bar) => bar.name))
  await expect(ranking.locator('.rating')).toHaveText(RANKING.map((bar) => bar.rating))
  await expect(list.getByRole('heading', { name: 'Bez ocen' })).toBeVisible()
  await expect(list.getByRole('button', { name: 'Kameralna', exact: true })).toBeVisible()

  // Krok 2: Piwnica Kupiecka (jedna piątka) jest niżej niż Pod Ratuszem (osiem ocen), co sprawdza już krok 1

  // Krok 3: wyłączonego baru nie ma na Liście
  await expect(list.getByText('Zamknięty Lokal')).toHaveCount(0)

  // Krok 4: „Najgorsze” odwraca kolejność, a numery miejsc zostają przy barach
  await list.getByRole('button', { name: 'Najgorsze' }).click()
  await expect(ranking.locator('.bar-rank')).toHaveText(RANKING.map((bar) => bar.rank).reverse())
  await expect(ranking.locator('.bar-name')).toHaveText(RANKING.map((bar) => bar.name).reverse())

  // Krok 5: wyszukiwanie fragmentu nazwy; zaimportowane bary z OSM trafiają tylko do „Bez ocen”
  await list.getByRole('button', { name: 'Najlepsze' }).click()
  await search.fill('pod')
  await expect(ranking.locator('.bar-name')).toHaveText(['Pod Ratuszem'])
  await expect(ranking.locator('.bar-rank')).toHaveText(['1.'])

  // Krok 6: wielkość liter nie ma znaczenia
  await search.fill('KUFEL')
  await expect(ranking.locator('.bar-name')).toHaveText(['Zielony Kufel'])

  // Krok 7: brak wyników
  await search.fill('xyz')
  await expect(list.getByText('Brak barów o takiej nazwie')).toBeVisible()

  // Krok 8: kliknięcie nazwy otwiera okienko baru z oceną i liczbą ocen
  await search.fill('')
  await ranking.getByRole('button', { name: 'Pod Ratuszem', exact: true }).click()
  const popup = page.getByRole('region', { name: 'Pod Ratuszem' })
  await expect(popup.getByText('4.6', { exact: true })).toBeVisible()
  await expect(popup.getByText('8 ocen', { exact: true })).toBeVisible()
})
