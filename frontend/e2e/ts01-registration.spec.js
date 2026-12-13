import { expect, test } from '@playwright/test'

// TS.01 Rejestracja i logowanie z docs/TESTY.md, kroki 1–7.
// Unikalny e-mail pozwala uruchamiać test wiele razy bez resetu bazy.
// Kroki 8–9 (drugie konto i hash hasła w bazie) zostają w scenariuszu ręcznym.

const PASSWORD = 'haslo1234'
const DISPLAY_NAME = 'Tester E2E'

test('TS.01 Rejestracja i logowanie', async ({ page }) => {
  const email = `e2e-${Date.now()}@test.pl`
  const dialog = page.getByRole('dialog', { name: 'Konto' })
  const loginButton = page.getByRole('button', { name: 'Zaloguj się', exact: true })
  const accountButton = page.getByRole('button', { name: `Konto: ${DISPLAY_NAME}` })

  await page.goto('/')

  // Krok 1: formularz rejestracji
  await loginButton.click()
  await dialog.getByRole('button', { name: 'Rejestracja' }).click()

  // Krok 2: za krótkie hasło i nazwa. Błąd jest opisem pola (aria-describedby), więc stoi przy nim.
  await dialog.getByLabel('E-mail').fill(email)
  await dialog.getByLabel('Hasło (min. 8 znaków)').fill('abc')
  await dialog.getByLabel('Nazwa użytkownika').fill('A')
  await dialog.getByRole('button', { name: 'Załóż konto' }).click()
  await expect(dialog.getByLabel('Hasło (min. 8 znaków)')).toHaveAccessibleDescription(
    'Hasło musi mieć co najmniej 8 znaków',
  )
  await expect(dialog.getByLabel('Nazwa użytkownika')).toHaveAccessibleDescription(
    'Nazwa musi mieć co najmniej 2 znaki',
  )

  // Krok 3: poprawne dane; okno się zamyka, a przycisk konta pokazuje nazwę
  await dialog.getByLabel('Hasło (min. 8 znaków)').fill(PASSWORD)
  await dialog.getByLabel('Nazwa użytkownika').fill(DISPLAY_NAME)
  await dialog.getByRole('button', { name: 'Załóż konto' }).click()
  await expect(dialog).toBeHidden()
  await expect(accountButton).toHaveText(DISPLAY_NAME)

  // Krok 4: wylogowanie
  await accountButton.click()
  await dialog.getByRole('button', { name: 'Wyloguj się' }).click()
  await expect(loginButton).toHaveText('Zaloguj')

  // Krok 5: ten sam e-mail drugi raz (409 z backendu)
  await loginButton.click()
  await dialog.getByRole('button', { name: 'Rejestracja' }).click()
  await dialog.getByLabel('E-mail').fill(email)
  await dialog.getByLabel('Hasło (min. 8 znaków)').fill(PASSWORD)
  await dialog.getByLabel('Nazwa użytkownika').fill(DISPLAY_NAME)
  await dialog.getByRole('button', { name: 'Załóż konto' }).click()
  await expect(dialog.getByLabel('E-mail')).toHaveAccessibleDescription('Konto z tym adresem e-mail już istnieje')

  // Krok 6: złe hasło (401 z backendu)
  await dialog.getByRole('button', { name: 'Logowanie' }).click()
  await dialog.getByLabel('E-mail').fill(email)
  await dialog.getByLabel('Hasło', { exact: true }).fill('zlehaslo1')
  await dialog.getByRole('button', { name: 'Zaloguj się' }).click()
  await expect(dialog.getByRole('alert')).toHaveText('Nieprawidłowy e-mail lub hasło')

  // Krok 7: poprawne hasło
  await dialog.getByLabel('Hasło', { exact: true }).fill(PASSWORD)
  await dialog.getByRole('button', { name: 'Zaloguj się' }).click()
  await expect(dialog).toBeHidden()
  await expect(accountButton).toHaveText(DISPLAY_NAME)
})
