import { defineConfig, devices } from '@playwright/test'

// Automatyczne wersje scenariuszy z docs/TESTY.md, wykonywane w przeglądarce Chromium.
// Wymagają działającego backendu z bazą i danymi testowymi (03_testdata.sql).
export default defineConfig({
  testDir: './e2e',
  // Wszystkie testy korzystają z jednej bazy, więc wykonują się po kolei
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: 'http://127.0.0.1:5173',
    // Przy błędzie zostaje zrzut ekranu i zapis przebiegu testu w test-results/
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  // Frontend startuje sam; już uruchomiony `npm run dev` jest używany bez startowania drugiego
  webServer: {
    command: 'npm run dev',
    url: 'http://127.0.0.1:5173',
    reuseExistingServer: true,
  },
})
