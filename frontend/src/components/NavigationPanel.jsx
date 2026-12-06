import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react'
import { getBars } from '../api'
import { searchAddresses } from '../fetchGeocode'
import { fetchOsrmRoute } from '../fetchOsrmRoute'
import { useSheetDrag } from '../useSheetDrag'
import CloseArrow from './CloseArrow'

function formatDistance(meters) {
  if (meters == null) {
    return ''
  }
  if (meters >= 1000) {
    return `${(meters / 1000).toLocaleString('pl-PL', { maximumFractionDigits: 1 })} km`
  }
  return `${Math.round(meters)} m`
}

function formatEta(seconds) {
  if (seconds == null) {
    return ''
  }
  const minutes = Math.max(1, Math.round(seconds / 60))
  return `${minutes} min`
}

function CarModeIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <path
        d="M5 15 H19 M6 13 L8 8 H16 L18 13 M7.5 17 A1.5 1.5 0 1 1 7.5 14 A1.5 1.5 0 1 1 7.5 17 M16.5 17 A1.5 1.5 0 1 1 16.5 14 A1.5 1.5 0 1 1 16.5 17"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function FootModeIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <circle cx="12" cy="6.5" r="2" fill="currentColor" />
      <path
        d="M12 9 V14 M10 11 L14 11 M11 14 L9.5 19 M13 14 L14.5 19 M10.5 17 L8.5 19 M13.5 17 L15.5 19"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function SwapIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
      <path
        d="M7 4 L7 9 M7 4 L4 7 M7 4 L10 7 M17 20 L17 15 M17 20 L14 17 M17 20 L20 17"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function SearchMagnifierIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <circle cx="11" cy="11" r="5.5" fill="none" stroke="currentColor" strokeWidth="2" />
      <path
        d="M15.5 15.5 L19.5 19.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  )
}

function PillClearIcon() {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
      <path
        d="M7 7 L17 17 M17 7 L7 17"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  )
}

// Przeciągnięcie uchwytu o tyle pikseli zwija albo rozwija panel od dołu
const SHEET_SWIPE_PX = 50

const ORIGIN_GEOCODE_MS = 300

function barMatchesOriginQuery(bar, lower) {
  if (bar.name.toLowerCase().includes(lower)) {
    return true
  }
  return Boolean(bar.address && bar.address.toLowerCase().includes(lower))
}

function mergeOriginSuggestions(barMatches, addresses) {
  const seen = new Set()
  const items = []
  for (const bar of barMatches) {
    const key = `${Number(bar.latitude).toFixed(5)},${Number(bar.longitude).toFixed(5)}`
    if (seen.has(key)) {
      continue
    }
    seen.add(key)
    items.push({ kind: 'bar', bar })
  }
  for (const address of addresses) {
    const key = `${address.lat.toFixed(5)},${address.lon.toFixed(5)}`
    if (seen.has(key)) {
      continue
    }
    seen.add(key)
    items.push({
      kind: 'address',
      label: address.label,
      lat: address.lat,
      lon: address.lon,
    })
  }
  return items
}

const NavigationPanel = forwardRef(function NavigationPanel(
  {
    open,
    barsVersion,
    navigation,
    userPosition,
    navPickTarget,
    onNavPickTargetChange,
    onNavigationChange,
    onClearRoute,
    onMapCoverChange,
    onClose,
  },
  ref,
) {
  const [bars, setBars] = useState([])
  const [originText, setOriginText] = useState('')
  const [destText, setDestText] = useState('')
  const [destSuggestions, setDestSuggestions] = useState([])
  const [originSuggestions, setOriginSuggestions] = useState([])
  const [routeError, setRouteError] = useState('')
  const [validationError, setValidationError] = useState('')
  const [routePending, setRoutePending] = useState(false)
  const destEditingRef = useRef(false)
  const originEditingRef = useRef(false)
  const originGeocodeQueryRef = useRef('')
  const originGeocodeTimerRef = useRef(null)
  const barsRef = useRef([])
  const wasOpenRef = useRef(false)
  // Panel od dołu na telefonie: zwinięty pokazuje tylko uchwyt i podsumowanie trasy
  const [sheetCollapsed, setSheetCollapsed] = useState(false)
  const cardRef = useRef(null)
  const sheetRef = useRef(null)
  const sheetHeadRef = useRef(null)
  // Obrót telefonu zmienia wysokość karty i panelu bez nowego renderu, więc zmiana rozmiaru okna wymusza ponowny pomiar
  const [, setWindowSize] = useState('')
  const { dragY, dragHandlers } = useSheetDrag((dy) => {
    if (dy > SHEET_SWIPE_PX) {
      setSheetCollapsed(true)
    } else if (dy < -SHEET_SWIPE_PX) {
      setSheetCollapsed(false)
    }
  })

  // Wysokość chowanej części zależy od treści (np. błąd albo przycisk czyszczenia), więc jest liczona po każdym renderze.
  // Wartość trafia do zmiennej CSS, którą używa przesunięcie panelu w App.css.
  // App dostaje wysokość karty u góry i widocznej części panelu od dołu, żeby kontrolki mapy były w odsłoniętej części.
  // Na komputerze i w poziomie karta i panel nie mają własnych pudełek (display: contents), więc obie wartości to 0.
  useLayoutEffect(() => {
    const sheet = sheetRef.current
    const hidden = Math.max(0, sheet.offsetHeight - sheetHeadRef.current.offsetHeight)
    sheet.style.setProperty('--sheet-hidden', `${hidden}px`)
    onMapCoverChange(cardRef.current.offsetHeight, sheet.offsetHeight - (sheetCollapsed ? hidden : 0))
  })

  useEffect(() => {
    function handleResize() {
      setWindowSize(`${window.innerWidth}x${window.innerHeight}`)
    }
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [])

  useImperativeHandle(ref, () => ({
    reportRouteError(message) {
      setRouteError(message)
    },
    clearRouteError() {
      setRouteError('')
    },
  }))

  useEffect(() => {
    if (!open) {
      return
    }
    let cancelled = false
    getBars()
      .then((data) => {
        if (!cancelled) {
          setBars(data)
        }
      })
      .catch(() => {
        if (!cancelled) {
          setBars([])
        }
      })
    return () => {
      cancelled = true
    }
  }, [open, barsVersion])

  useEffect(() => {
    barsRef.current = bars
  }, [bars])

  // Po załadowaniu listy barów odśwież podpowiedzi, jeśli użytkownik już wpisywał start.
  useEffect(() => {
    if (!open || !originEditingRef.current) {
      return
    }
    const trimmed = originText.trim()
    if (trimmed.length < 2) {
      return
    }
    const lower = trimmed.toLowerCase()
    const barMatches = bars.filter((bar) => barMatchesOriginQuery(bar, lower)).slice(0, 6)
    setOriginSuggestions((prev) => {
      const addressPayload = prev
        .filter((item) => item.kind === 'address')
        .map((item) => ({ label: item.label, lat: item.lat, lon: item.lon }))
      return mergeOriginSuggestions(barMatches, addressPayload)
    })
  }, [bars, open, originText])

  useEffect(() => {
    if (!open) {
      wasOpenRef.current = false
      destEditingRef.current = false
      originEditingRef.current = false
      originGeocodeQueryRef.current = ''
      if (originGeocodeTimerRef.current != null) {
        window.clearTimeout(originGeocodeTimerRef.current)
        originGeocodeTimerRef.current = null
      }
      return
    }

    const justOpened = !wasOpenRef.current
    wasOpenRef.current = true

    // Pola synchronizują się przy otwarciu panelu lub po wyborze z mapy, nie przy każdym klawiszu.
    if (justOpened || !originEditingRef.current) {
      setOriginText(navigation.origin?.label ?? '')
    }
    if (justOpened || !destEditingRef.current) {
      setDestText(navigation.dest?.label ?? '')
    }
  }, [open, navigation.origin, navigation.dest])

  function handleUseMyLocation() {
    setValidationError('')
    setRouteError('')
    if (!userPosition) {
      setValidationError('Ustaw lokalizację na mapie, a potem wybierz „Użyj lokalizacji”.')
      return
    }
    onNavPickTargetChange?.(null)
    onNavigationChange((prev) => ({
      ...prev,
      origin: {
        lat: userPosition.lat,
        lon: userPosition.lon,
        label: 'Moja lokalizacja',
      },
      route: null,
      distanceM: null,
      durationS: null,
    }))
    clearOriginGeocodeTimer()
    originGeocodeQueryRef.current = ''
    originEditingRef.current = false
    setOriginSuggestions([])
    setOriginText('Moja lokalizacja')
  }

  function clearOriginGeocodeTimer() {
    if (originGeocodeTimerRef.current != null) {
      window.clearTimeout(originGeocodeTimerRef.current)
      originGeocodeTimerRef.current = null
    }
  }

  function handleOriginInput(value) {
    originEditingRef.current = true
    setOriginText(value)
    setValidationError('')
    const trimmed = value.trim()
    if (trimmed.length < 2) {
      clearOriginGeocodeTimer()
      originGeocodeQueryRef.current = ''
      setOriginSuggestions([])
      onNavigationChange((prev) => ({
        ...prev,
        origin: null,
        route: null,
        distanceM: null,
        durationS: null,
      }))
      return
    }

    const lower = trimmed.toLowerCase()
    const barMatches = bars.filter((bar) => barMatchesOriginQuery(bar, lower)).slice(0, 6)
    setOriginSuggestions(mergeOriginSuggestions(barMatches, []))

    const exact = bars.find((bar) => bar.name.toLowerCase() === lower)
    if (exact) {
      onNavigationChange((prev) => ({
        ...prev,
        origin: { lat: exact.latitude, lon: exact.longitude, label: exact.name },
      }))
    } else if (!navigation.origin || navigation.origin.label !== trimmed) {
      onNavigationChange((prev) => ({
        ...prev,
        origin: null,
        route: null,
        distanceM: null,
        durationS: null,
      }))
    }

    originGeocodeQueryRef.current = trimmed
    clearOriginGeocodeTimer()
    originGeocodeTimerRef.current = window.setTimeout(async () => {
      const query = trimmed
      const addresses = await searchAddresses(query)
      if (originGeocodeQueryRef.current !== query) {
        return
      }
      const latestLower = query.toLowerCase()
      const latestBars = barsRef.current
        .filter((bar) => barMatchesOriginQuery(bar, latestLower))
        .slice(0, 6)
      setOriginSuggestions(mergeOriginSuggestions(latestBars, addresses))
    }, ORIGIN_GEOCODE_MS)
  }

  function pickOriginSuggestion(item) {
    originEditingRef.current = false
    clearOriginGeocodeTimer()
    originGeocodeQueryRef.current = ''
    const label = item.kind === 'bar' ? item.bar.name : item.label
    const lat = item.kind === 'bar' ? item.bar.latitude : item.lat
    const lon = item.kind === 'bar' ? item.bar.longitude : item.lon
    setOriginText(label)
    setOriginSuggestions([])
    setValidationError('')
    onNavPickTargetChange?.(null)
    onNavigationChange((prev) => ({
      ...prev,
      origin: { lat, lon, label },
      route: null,
      distanceM: null,
      durationS: null,
    }))
  }

  function handleDestInput(value) {
    destEditingRef.current = true
    setDestText(value)
    setValidationError('')
    const trimmed = value.trim()
    if (trimmed.length < 2) {
      setDestSuggestions([])
      onNavigationChange((prev) => ({
        ...prev,
        dest: null,
        route: null,
        distanceM: null,
        durationS: null,
      }))
      return
    }
    const lower = trimmed.toLowerCase()
    const matches = bars
      .filter((bar) => bar.name.toLowerCase().includes(lower))
      .slice(0, 6)
    setDestSuggestions(matches)
    const exact = bars.find((bar) => bar.name.toLowerCase() === lower)
    if (exact) {
      onNavigationChange((prev) => ({
        ...prev,
        dest: { lat: exact.latitude, lon: exact.longitude, label: exact.name },
      }))
    } else if (!navigation.dest || navigation.dest.label !== trimmed) {
      onNavigationChange((prev) => ({ ...prev, dest: null, route: null, distanceM: null, durationS: null }))
    }
  }

  function pickDestBar(bar) {
    destEditingRef.current = false
    setDestText(bar.name)
    setDestSuggestions([])
    setValidationError('')
    onNavPickTargetChange?.(null)
    onNavigationChange((prev) => ({
      ...prev,
      dest: { lat: bar.latitude, lon: bar.longitude, label: bar.name },
      route: null,
      distanceM: null,
      durationS: null,
    }))
  }

  function activatePickTarget(target) {
    onNavPickTargetChange?.(target)
    setValidationError('')
    setRouteError('')
  }

  function handleSwap() {
    clearOriginGeocodeTimer()
    originGeocodeQueryRef.current = ''
    setOriginSuggestions([])
    destEditingRef.current = false
    originEditingRef.current = false
    setValidationError('')
    setRouteError('')
    // Teksty pól ustawiane poza funkcją przekazaną do setState, bo ta funkcja nie powinna zmieniać innego stanu.
    setOriginText(navigation.dest?.label ?? '')
    setDestText(navigation.origin?.label ?? '')

    // Wyznaczona trasa zostaje na mapie do czasu przeliczenia w odwrotnym kierunku, więc nie znika na chwilę
    const hadRoute = navigation.route?.length > 0
    if (hadRoute) {
      onNavigationChange((prev) => ({ ...prev, origin: prev.dest, dest: prev.origin }))
      runRouteComputation(navigation.dest, navigation.origin)
      return
    }
    onNavigationChange((prev) => ({
      ...prev,
      origin: prev.dest,
      dest: prev.origin,
      route: null,
      distanceM: null,
      durationS: null,
    }))
  }

  async function runRouteComputation(origin, dest, profileOverride) {
    setRouteError('')
    setValidationError('')

    if (!origin?.lat || !origin?.lon) {
      setValidationError(
        'Ustaw punkt początkowy — wpisz adres, wybierz bar lub punkt na mapie, albo użyj „Użyj lokalizacji”.',
      )
      return false
    }
    if (!dest?.lat || !dest?.lon) {
      setValidationError('Wybierz miejsce docelowe z listy barów lub z mapy (przycisk Nawigacja w okienku baru).')
      return false
    }

    setRoutePending(true)
    try {
      const profile = profileOverride ?? navigation.routeProfile ?? 'driving'
      const result = await fetchOsrmRoute(origin.lat, origin.lon, dest.lat, dest.lon, profile)
      onNavigationChange((prev) => ({ ...prev, ...result }))
      return true
    } catch (err) {
      setRouteError(err.message)
      onClearRoute()
      return false
    } finally {
      setRoutePending(false)
    }
  }

  async function handleComputeRoute() {
    await runRouteComputation(navigation.origin, navigation.dest)
  }

  function handleClearRoute() {
    setRouteError('')
    onClearRoute()
  }

  function handleClearOrigin() {
    originEditingRef.current = false
    clearOriginGeocodeTimer()
    originGeocodeQueryRef.current = ''
    setValidationError('')
    setRouteError('')
    onNavPickTargetChange?.(null)
    setOriginText('')
    setOriginSuggestions([])
    onNavigationChange((prev) => ({
      ...prev,
      origin: null,
      route: null,
      distanceM: null,
      durationS: null,
    }))
    onClearRoute()
  }

  function handleClearDest() {
    destEditingRef.current = false
    setValidationError('')
    setRouteError('')
    onNavPickTargetChange?.(null)
    setDestText('')
    setDestSuggestions([])
    onNavigationChange((prev) => ({
      ...prev,
      dest: null,
      route: null,
      distanceM: null,
      durationS: null,
    }))
    onClearRoute()
  }

  async function setRouteProfile(profile) {
    setRouteError('')
    const origin = navigation.origin
    const dest = navigation.dest
    onNavigationChange((prev) => ({
      ...prev,
      routeProfile: profile,
      route: null,
      distanceM: null,
      durationS: null,
    }))
    if (origin?.lat != null && dest?.lat != null) {
      await runRouteComputation(origin, dest, profile)
    }
  }

  const routeProfile = navigation.routeProfile ?? 'driving'
  const hasRoute = navigation.route != null && navigation.route.length > 0
  const showOriginClear =
    originText.trim() !== '' || (navigation.origin?.lat != null && navigation.origin?.lon != null)
  const showDestClear =
    destText.trim() !== '' || (navigation.dest?.lat != null && navigation.dest?.lon != null)

  return (
    <aside
      className={['side-panel', 'side-panel-left', 'nav-panel', open ? 'is-open' : '']
        .filter(Boolean)
        .join(' ')}
      aria-label="Wskazówki dojazdu"
      aria-hidden={!open}
      inert={!open}
    >
      {/* Na telefonie karta z polami trasy jest u góry mapy, a reszta w panelu od dołu (App.css) */}
      <div ref={cardRef} className="nav-route-card">
        <header className="nav-header">
          <div className="nav-header-row panel-nav-row">
            <button className="close-button" type="button" onClick={onClose} aria-label="Zamknij nawigację">
              <CloseArrow direction="left" />
            </button>
            <h1>Wskazówki dojazdu</h1>
          </div>
          <div className="top-divider" />
        </header>

        <div className="nav-route-block">
          <div className="nav-track" aria-hidden="true">
            <span className="nav-track-dot nav-track-dot-origin" />
            <span className="nav-track-line" />
            <span className="nav-track-pin" />
          </div>

          <div className="nav-inputs">
            <div className="nav-field-row nav-field-origin">
              <div className="nav-pill-wrap">
                <input
                  className={[
                    'nav-pill-input',
                    navPickTarget === 'origin' ? 'nav-pill-input--pick-active' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  type="search"
                  placeholder="Wybierz punkt początkowy"
                  value={originText}
                  aria-label="Punkt początkowy"
                  onChange={(event) => handleOriginInput(event.target.value)}
                  onFocus={() => {
                    activatePickTarget('origin')
                    if (originText.trim().length >= 2) {
                      handleOriginInput(originText)
                    }
                  }}
                  onClick={() => activatePickTarget('origin')}
                  onBlur={() => {
                    window.setTimeout(() => setOriginSuggestions([]), 150)
                  }}
                />
                {showOriginClear ? (
                  <button
                    type="button"
                    className="nav-pill-clear-btn"
                    aria-label="Wyczyść punkt początkowy"
                    onClick={handleClearOrigin}
                  >
                    <PillClearIcon />
                  </button>
                ) : (
                  <span className="nav-field-search-icon">
                    <SearchMagnifierIcon />
                  </span>
                )}
              </div>
              {navPickTarget === 'origin' && originSuggestions.length === 0 ? (
                <p className="nav-pick-hint" role="status">
                  Wpisz adres, wybierz bar lub kliknij punkt na mapie.
                </p>
              ) : null}
              {originSuggestions.length > 0 ? (
                <ul className="nav-suggestions" role="listbox">
                  {originSuggestions.map((item) => {
                    if (item.kind === 'bar') {
                      return (
                        <li key={`bar-${item.bar.id}`}>
                          <button
                            type="button"
                            role="option"
                            onMouseDown={() => pickOriginSuggestion(item)}
                          >
                            {item.bar.name}
                          </button>
                        </li>
                      )
                    }
                    return (
                      <li key={`addr-${item.lat}-${item.lon}`}>
                        <button
                          type="button"
                          role="option"
                          onMouseDown={() => pickOriginSuggestion(item)}
                        >
                          {item.label}
                        </button>
                      </li>
                    )
                  })}
                </ul>
              ) : null}
              {userPosition ? (
                <button type="button" className="nav-use-location-btn" onClick={handleUseMyLocation}>
                  Użyj lokalizacji
                </button>
              ) : null}
            </div>
            <div className="nav-field-row nav-field-dest">
              <div className="nav-pill-wrap">
                <input
                  className={[
                    'nav-pill-input',
                    navPickTarget === 'dest' ? 'nav-pill-input--pick-active' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  type="search"
                  placeholder="Wybierz miejsce docelowe"
                  value={destText}
                  aria-label="Miejsce docelowe"
                  onChange={(event) => handleDestInput(event.target.value)}
                  onFocus={() => {
                    activatePickTarget('dest')
                    if (destText.trim().length >= 2) {
                      handleDestInput(destText)
                    }
                  }}
                  onClick={() => activatePickTarget('dest')}
                  onBlur={() => {
                    window.setTimeout(() => setDestSuggestions([]), 150)
                  }}
                />
                {showDestClear ? (
                  <button
                    type="button"
                    className="nav-pill-clear-btn"
                    aria-label="Wyczyść miejsce docelowe"
                    onClick={handleClearDest}
                  >
                    <PillClearIcon />
                  </button>
                ) : (
                  <span className="nav-field-search-icon">
                    <SearchMagnifierIcon />
                  </span>
                )}
              </div>
              {navPickTarget === 'dest' && destSuggestions.length === 0 ? (
                <p className="nav-pick-hint" role="status">
                  Kliknij punkt na mapie lub bar.
                </p>
              ) : null}
              {destSuggestions.length > 0 ? (
                <ul className="nav-suggestions" role="listbox">
                  {destSuggestions.map((bar) => (
                    <li key={bar.id}>
                      <button type="button" role="option" onMouseDown={() => pickDestBar(bar)}>
                        {bar.name}
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          </div>

          <button
            type="button"
            className="nav-swap-btn"
            onClick={handleSwap}
            aria-label="Zamień punkt początkowy z docelowym"
          >
            <SwapIcon />
          </button>
        </div>
      </div>

      <div
        ref={sheetRef}
        className={[
          'nav-sheet',
          sheetCollapsed ? 'is-collapsed' : '',
          dragY != null ? 'is-dragging' : '',
        ]
          .filter(Boolean)
          .join(' ')}
        style={dragY != null ? { '--sheet-drag': `${dragY}px` } : undefined}
      >
        <div ref={sheetHeadRef} className="nav-sheet-head" {...dragHandlers}>
          <button
            type="button"
            className="nav-sheet-handle"
            aria-expanded={!sheetCollapsed}
            aria-label={sheetCollapsed ? 'Rozwiń panel trasy' : 'Zwiń panel trasy'}
            onClick={() => setSheetCollapsed((collapsed) => !collapsed)}
          >
            <span className="nav-sheet-grip" aria-hidden="true" />
          </button>
          {hasRoute ? (
            <div className="nav-summary">
              <p className="nav-summary-stats">
                <span>{formatDistance(navigation.distanceM)}</span>
                <span aria-hidden="true"> · </span>
                <span>ok. {formatEta(navigation.durationS)}</span>
              </p>
            </div>
          ) : null}
        </div>

        <div className="nav-mode-toggle" role="group" aria-label="Tryb trasy">
          <button
            type="button"
            className="nav-mode-btn"
            aria-pressed={routeProfile === 'driving'}
            onClick={() => setRouteProfile('driving')}
          >
            <CarModeIcon />
            Samochód
          </button>
          <button
            type="button"
            className="nav-mode-btn"
            aria-pressed={routeProfile === 'foot'}
            onClick={() => setRouteProfile('foot')}
          >
            <FootModeIcon />
            Pieszo
          </button>
        </div>

        {validationError ? (
          <p className="nav-error" role="alert">
            {validationError}
          </p>
        ) : null}
        {routeError ? (
          <p className="nav-error" role="alert">
            {routeError}
          </p>
        ) : null}

        <button
          type="button"
          className="nav-route-btn"
          disabled={routePending}
          onClick={handleComputeRoute}
        >
          {routePending ? 'Wyznaczanie…' : 'Wyznacz trasę'}
        </button>

        {hasRoute ? (
          <button type="button" className="nav-clear-btn" onClick={handleClearRoute}>
            Wyczyść trasę
          </button>
        ) : null}
      </div>
    </aside>
  )
})

export default NavigationPanel
