import { useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png'
import markerIcon from 'leaflet/dist/images/marker-icon.png'
import markerShadow from 'leaflet/dist/images/marker-shadow.png'
import { getBars, getDrinks, getNearby } from '../api'
import BarPopup from './BarPopup'
import NearbyList from './NearbyList'
import { LocateCrosshairIcon } from './icons'
import { USER_LOCATION_ARROW_MARKUP } from './icons/UserLocationArrowIcon'

const WROCLAW_CENTER = [51.11, 17.04]
const INITIAL_ZOOM = 13
const LOCATE_ZOOM = 15
const USER_MARKER_SIZE = 64
const NEARBY_RADIUS_M = 2000
// Leaflet wpisuje kolor do atrybutu stroke linii SVG, a tam zmienna CSS też działa
const ROUTE_COLOR = 'var(--accent-magenta)'

// Vite nie serwuje domyślnych ścieżek ikon Leaflet.
delete L.Icon.Default.prototype._getIconUrl
L.Icon.Default.mergeOptions({
  iconUrl: markerIcon,
  iconRetinaUrl: markerIcon2x,
  shadowUrl: markerShadow,
})

const BAR_MARKER_ICON_HEIGHT = 34
const BAR_MARKER_ICON_WIDTH_RATING = 72
const BAR_MARKER_ICON_WIDTH_PRICE = 108
const BAR_MARKER_ICON_WIDTH_NO_DATA = 128

const BAR_MARKER_STAR_SVG =
  '<svg class="bar-marker-star-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" fill="currentColor"/></svg>'

const BAR_MARKER_DOLLAR_SVG =
  '<svg class="bar-marker-dollar-icon" viewBox="0 0 24 24" aria-hidden="true"><text x="12" y="18" text-anchor="middle" font-size="18" font-family="Inter, sans-serif" font-weight="700" fill="currentColor">$</text></svg>'

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function formatMarkerRating(avgRating) {
  return avgRating == null ? '–' : avgRating.toFixed(1)
}

// Mapa pokazuje cenę jednego napoju we wszystkich barach, żeby ceny dało się porównać (WB.02).
// Domyślnie piwo lane 500 ml, bo jest w prawie każdym barze; inny napój wybiera się z listy przy przełączniku.
const DEFAULT_MAP_DRINK_NAME = 'Piwo lane'
const DEFAULT_MAP_DRINK_VOLUME_ML = 500

function mapDrinkPriceAmount(prices, drinkId) {
  // v_current_prices zwraca najwyżej jedną aktualną cenę na parę bar–napój.
  const price = (prices ?? []).find((p) => p.drink_id === drinkId)
  return price ? price.amount : null
}

function formatMarkerPrice(amount) {
  if (amount == null) {
    return 'brak danych'
  }
  return `${amount.toLocaleString('pl-PL', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} zł`
}

function createBarMarkerIcon(mode, bar, drinkId) {
  let leadingSvg
  let labelText
  let iconWidth

  if (mode === 'rating') {
    leadingSvg = BAR_MARKER_STAR_SVG
    labelText = escapeHtml(formatMarkerRating(bar.avg_rating))
    iconWidth = BAR_MARKER_ICON_WIDTH_RATING
  } else {
    leadingSvg = BAR_MARKER_DOLLAR_SVG
    const amount = mapDrinkPriceAmount(bar.prices, drinkId)
    labelText = escapeHtml(formatMarkerPrice(amount))
    iconWidth = amount == null ? BAR_MARKER_ICON_WIDTH_NO_DATA : BAR_MARKER_ICON_WIDTH_PRICE
  }

  // alt działa w Leaflet tylko dla ikon <img>, więc nazwę dla czytnika ekranu niesie ukryty tekst.
  const nameText = `<span class="sr-only">${escapeHtml(bar.name)}: </span>`
  const html = `<div class="bar-marker-pill">${nameText}${leadingSvg}<span class="bar-marker-value">${labelText}</span></div>`
  return L.divIcon({
    className: 'bar-marker',
    html,
    iconSize: [iconWidth, BAR_MARKER_ICON_HEIGHT],
    // Kotwica na czubku strzałki pod pigułką.
    iconAnchor: [iconWidth / 2, BAR_MARKER_ICON_HEIGHT],
  })
}

function createRouteStartIcon() {
  return L.divIcon({
    className: 'route-marker',
    html: '<div class="route-marker-start"></div>',
    iconSize: [14, 14],
    iconAnchor: [7, 7],
  })
}

function createRouteEndIcon() {
  return L.divIcon({
    className: 'route-marker',
    html: '<div class="route-marker-end"></div>',
    iconSize: [22, 30],
    iconAnchor: [11, 28],
  })
}

function isNavPoint(point) {
  return (
    point?.lat != null &&
    point?.lon != null &&
    Number.isFinite(point.lat) &&
    Number.isFinite(point.lon)
  )
}

function createUserLocationIcon(headingDeg) {
  const rotation = Number.isFinite(headingDeg) ? headingDeg : 0
  const html = `<div class="user-location-marker" role="img" aria-label="Twoja lokalizacja"><div class="user-location-halo"></div><div class="user-location-arrow" style="transform: rotate(${rotation}deg)">${USER_LOCATION_ARROW_MARKUP}</div></div>`
  return L.divIcon({
    className: 'user-location',
    html,
    iconSize: [USER_MARKER_SIZE, USER_MARKER_SIZE],
    iconAnchor: [USER_MARKER_SIZE / 2, USER_MARKER_SIZE / 2],
  })
}

function MapScreen({
  selectedBarId,
  favoriteIds,
  barsVersion,
  loggedIn,
  favoriteError,
  onSelectBar,
  onToggleFavorite,
  onRate,
  onConfirmPrice,
  onReportPrice,
  onDisablePrice,
  onRequireLogin,
  onUserLocationChange,
  navigation,
  navPickTarget,
  onNavigationPick,
  onNavigateToBar,
}) {
  const mapContainerRef = useRef(null)
  const mapRef = useRef(null)
  const markersLayerRef = useRef(null)
  const routeLayerRef = useRef(null)
  const userMarkerRef = useRef(null)
  const geoPendingRef = useRef(false)
  const userMovedMapRef = useRef(false)
  const fitBoundsDoneRef = useRef(false)
  const [mapReady, setMapReady] = useState(false)
  const [bars, setBars] = useState([])
  const [mode, setMode] = useState('rating')
  // Aktywne napoje do wyboru w trybie cen i id napoju wybranego z listy (null, dopóki nikt nie wybrał)
  const [drinks, setDrinks] = useState([])
  const [selectedDrinkId, setSelectedDrinkId] = useState(null)
  const [fetchError, setFetchError] = useState('')
  // Tylko pierwsze pobranie; odświeżenie po zapisie w panelu administratora zostawia widoczne markery
  const [barsLoading, setBarsLoading] = useState(true)
  const [onlyFavorites, setOnlyFavorites] = useState(false)
  const [geoPending, setGeoPending] = useState(false)
  const [geoAlert, setGeoAlert] = useState('')
  const [nearbyOpen, setNearbyOpen] = useState(false)
  const [nearbyBars, setNearbyBars] = useState([])
  const [nearbyError, setNearbyError] = useState('')
  // Po wylogowaniu filtr nie działa, żeby mapa nie została pusta; po ponownym zalogowaniu wraca
  const showOnlyFavorites = onlyFavorites && loggedIn
  const noFavoritesVisible =
    showOnlyFavorites && bars.length > 0 && !bars.some((bar) => favoriteIds.includes(bar.id))
  // Bez wyboru albo po wyłączeniu wybranego napoju przez administratora mapa wraca do napoju domyślnego
  const mapDrink =
    drinks.find((drink) => drink.id === selectedDrinkId) ??
    drinks.find(
      (drink) => drink.name === DEFAULT_MAP_DRINK_NAME && drink.volume_ml === DEFAULT_MAP_DRINK_VOLUME_ML,
    ) ??
    drinks[0] ??
    null
  const mapDrinkId = mapDrink?.id ?? null

  useEffect(() => {
    if (!mapContainerRef.current) {
      return
    }

    const map = L.map(mapContainerRef.current, {
      center: WROCLAW_CENTER,
      zoom: INITIAL_ZOOM,
      zoomControl: false,
    })

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map)

    // Prawy dolny róg zajmują kontrolki i panel listy, a źródło danych ma być widoczne (WNF.09).
    map.attributionControl.setPosition('bottomleft')

    // Przesunięcie albo zoom przed odpowiedzią API blokuje późniejsze fitBounds.
    map.on('dragstart zoomstart', () => {
      userMovedMapRef.current = true
    })

    mapRef.current = map
    setMapReady(true)

    return () => {
      if (userMarkerRef.current) {
        userMarkerRef.current = null
      }
      map.remove()
      mapRef.current = null
      setMapReady(false)
    }
  }, [])

  useEffect(() => {
    if (!geoAlert) {
      return
    }
    const timer = setTimeout(() => setGeoAlert(''), 5000)
    return () => clearTimeout(timer)
  }, [geoAlert])

  useEffect(() => {
    if (!nearbyError) {
      return
    }
    const timer = setTimeout(() => setNearbyError(''), 5000)
    return () => clearTimeout(timer)
  }, [nearbyError])

  function clearNearbyList() {
    setNearbyOpen(false)
    setNearbyBars([])
    setNearbyError('')
  }

  function clearUserMarker() {
    const map = mapRef.current
    if (userMarkerRef.current && map) {
      map.removeLayer(userMarkerRef.current)
      userMarkerRef.current = null
    }
    clearNearbyList()
    onUserLocationChange?.(null)
  }

  function handleLocate() {
    const map = mapRef.current
    if (!map || geoPendingRef.current) {
      return
    }

    if (!navigator.geolocation) {
      setGeoAlert('Przeglądarka nie obsługuje lokalizacji. Mapa działa dalej.')
      return
    }

    // Każde kliknięcie pobiera świeżą pozycję, więc lista „W pobliżu” otwiera się ponownie i jest aktualna.
    // Stary marker zostaje do czasu odpowiedzi, żeby nie znikał podczas oczekiwania.
    setGeoAlert('')
    setNearbyError('')
    geoPendingRef.current = true
    setGeoPending(true)

    navigator.geolocation.getCurrentPosition(
      (position) => {
        geoPendingRef.current = false
        setGeoPending(false)

        const map = mapRef.current
        if (!map) {
          return
        }

        if (userMarkerRef.current) {
          map.removeLayer(userMarkerRef.current)
        }

        const { latitude, longitude, heading } = position.coords
        const headingDeg = Number.isFinite(heading) ? heading : 0
        const marker = L.marker([latitude, longitude], {
          icon: createUserLocationIcon(headingDeg),
          interactive: false,
          zIndexOffset: 1000,
        })
        marker.addTo(map)
        userMarkerRef.current = marker
        map.setView([latitude, longitude], LOCATE_ZOOM)

        onUserLocationChange?.({
          lat: latitude,
          lon: longitude,
          heading: Number.isFinite(heading) ? heading : null,
        })

        getNearby(latitude, longitude, NEARBY_RADIUS_M)
          .then((nearby) => {
            if (!mapRef.current) {
              return
            }
            setNearbyBars(nearby)
            setNearbyOpen(true)
            setNearbyError('')
          })
          .catch((err) => {
            if (!mapRef.current) {
              return
            }
            setNearbyError(err.message || 'Nie udało się pobrać barów w pobliżu.')
          })
      },
      (error) => {
        geoPendingRef.current = false
        setGeoPending(false)
        clearUserMarker()

        let message = ''
        if (error.code === 1) {
          message = 'Bez zgody na lokalizację mapa działa dalej.'
        } else if (error.code === 2) {
          message = 'Nie udało się ustalić lokalizacji.'
        } else if (error.code === 3) {
          message = 'Upłynął limit czasu na lokalizację.'
        }
        if (message) {
          setGeoAlert(message)
        }
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    )
  }

  useEffect(() => {
    if (!mapReady) {
      return
    }
    const map = mapRef.current

    // Kliknięcie markera nie dociera do mapy (bubblingMouseEvents: false), więc to tylko klik w puste miejsce.
    function handleMapClick(event) {
      if (navPickTarget && onNavigationPick) {
        const { lat, lng } = event.latlng
        onNavigationPick(lat, lng, 'Punkt na mapie')
        return
      }
      onSelectBar(null)
    }

    map.on('click', handleMapClick)
    return () => {
      map.off('click', handleMapClick)
    }
  }, [mapReady, navPickTarget, onNavigationPick, onSelectBar])

  useEffect(() => {
    let cancelled = false

    // Napoje razem z barami, bo administrator może dodać albo wyłączyć napój tak samo jak bar
    Promise.all([getBars(), getDrinks()])
      .then(([fetchedBars, fetchedDrinks]) => {
        // Odpowiedź po odmontowaniu (np. StrictMode) nie aktualizuje stanu.
        if (cancelled) {
          return
        }
        setFetchError('')
        setBars(fetchedBars)
        setDrinks(fetchedDrinks)
        setBarsLoading(false)
      })
      .catch((err) => {
        if (!cancelled) {
          setFetchError(err.message)
          setBarsLoading(false)
        }
      })

    return () => {
      cancelled = true
    }
    // Zmiana barsVersion po zapisie w panelu administratora pobiera bary od nowa
  }, [barsVersion])

  useEffect(() => {
    if (!mapReady) {
      return
    }
    const map = mapRef.current
    if (!map) {
      return
    }

    // Poprzednią warstwę usuwa cleanup tego efektu przed kolejnym uruchomieniem.
    const layer = L.layerGroup()
    const boundsPoints = []

    // Filtr „tylko ulubione” (HU.08) ukrywa pozostałe markery, ale nie zmienia pobranej listy barów
    const visibleBars = showOnlyFavorites
      ? bars.filter((bar) => favoriteIds.includes(bar.id))
      : bars

    for (const bar of visibleBars) {
      const point = [bar.latitude, bar.longitude]
      // title daje podpowiedź po najechaniu.
      L.marker(point, { icon: createBarMarkerIcon(mode, bar, mapDrinkId), title: bar.name })
        .on('click', () => {
          if (navPickTarget && onNavigationPick) {
            onNavigationPick(bar.latitude, bar.longitude, bar.name)
            return
          }
          onSelectBar(bar.id)
        })
        .addTo(layer)
      boundsPoints.push(point)
    }

    layer.addTo(map)
    markersLayerRef.current = layer

    // Tylko przy pierwszym zestawie punktów — zmiana trybu nie przesuwa widoku.
    if (!fitBoundsDoneRef.current && boundsPoints.length > 0 && !userMovedMapRef.current) {
      // maxZoom ogranicza przybliżenie, gdy jest tylko jeden bar.
      map.fitBounds(boundsPoints, { padding: [40, 40], maxZoom: 16 })
      fitBoundsDoneRef.current = true
    }

    return () => {
      if (map.hasLayer(layer)) {
        map.removeLayer(layer)
      }
      if (markersLayerRef.current === layer) {
        markersLayerRef.current = null
      }
    }
  }, [
    bars,
    mode,
    mapDrinkId,
    mapReady,
    navPickTarget,
    onNavigationPick,
    onSelectBar,
    showOnlyFavorites,
    favoriteIds,
  ])

  useEffect(() => {
    if (!mapReady) {
      return
    }
    const map = mapRef.current
    if (!map) {
      return
    }

    if (routeLayerRef.current) {
      map.removeLayer(routeLayerRef.current)
      routeLayerRef.current = null
    }

    const routeCoords = navigation?.route
    const origin = navigation?.origin
    const dest = navigation?.dest
    const hasRoute = routeCoords?.length > 0
    const hasOrigin = isNavPoint(origin)
    const hasDest = isNavPoint(dest)

    if (!hasRoute && !hasOrigin && !hasDest) {
      return
    }

    const layer = L.layerGroup()
    let polyline = null

    if (hasRoute) {
      polyline = L.polyline(routeCoords, {
        color: ROUTE_COLOR,
        weight: 6,
        opacity: 0.85,
      })
      polyline.addTo(layer)

      L.marker(routeCoords[0], {
        icon: createRouteStartIcon(),
        interactive: false,
        zIndexOffset: 500,
      }).addTo(layer)
      L.marker(routeCoords[routeCoords.length - 1], {
        icon: createRouteEndIcon(),
        interactive: false,
        zIndexOffset: 500,
      }).addTo(layer)
    } else {
      // Ikony startu i celu także przed wyznaczeniem trasy (np. klik na mapie).
      if (hasOrigin) {
        L.marker([origin.lat, origin.lon], {
          icon: createRouteStartIcon(),
          interactive: false,
          zIndexOffset: 500,
        }).addTo(layer)
      }
      if (hasDest) {
        L.marker([dest.lat, dest.lon], {
          icon: createRouteEndIcon(),
          interactive: false,
          zIndexOffset: 500,
        }).addTo(layer)
      }
    }

    layer.addTo(map)
    routeLayerRef.current = layer

    if (polyline) {
      // Trasa mieści się w części mapy, której nie zasłania otwarty panel nawigacji
      const paddingTopLeft = [48, 48]
      const paddingBottomRight = [48, 48]
      const navPanel = document.querySelector('.nav-panel.is-open')
      if (navPanel) {
        const panelBox = navPanel.getBoundingClientRect()
        const mapBox = map.getContainer().getBoundingClientRect()
        // Na komputerze panel od dołu nie ma własnego pudełka (display: contents), więc jego wysokość to 0
        const sheetBox = navPanel.querySelector('.nav-sheet').getBoundingClientRect()
        if (sheetBox.height > 0) {
          // Telefon w pionie: karta z polami zasłania górę mapy, a panel od dołu jej dół
          const coveredTop = navPanel.querySelector('.nav-route-card').getBoundingClientRect().bottom - mapBox.top
          const coveredBottom = mapBox.bottom - sheetBox.top
          if (mapBox.height - coveredTop - coveredBottom > 150) {
            paddingTopLeft[1] += coveredTop
            paddingBottomRight[1] += coveredBottom
          }
        } else if (panelBox.right - mapBox.left > mapBox.width * 0.6) {
          // Panel na prawie całą szerokość (telefon w poziomie) zasłania górę mapy
          const coveredTop = panelBox.bottom - mapBox.top
          // Gdy panel zasłania prawie całą wysokość, trasa zostaje dopasowana do całej mapy
          if (mapBox.height - coveredTop > 150) {
            paddingTopLeft[1] += coveredTop
          }
        } else {
          // Węższy panel (komputer) zasłania lewą część mapy
          paddingTopLeft[0] += panelBox.right - mapBox.left
        }
      }
      map.fitBounds(polyline.getBounds(), { paddingTopLeft, paddingBottomRight })
    }

    return () => {
      if (map.hasLayer(layer)) {
        map.removeLayer(layer)
      }
      if (routeLayerRef.current === layer) {
        routeLayerRef.current = null
      }
    }
  }, [navigation?.route, navigation?.origin, navigation?.dest, mapReady])

  return (
    <section
      className={['map-screen', navPickTarget ? 'map-nav-pick' : ''].filter(Boolean).join(' ')}
      aria-label="Mapa"
    >
      <div className="map-canvas" ref={mapContainerRef} />
      {selectedBarId != null ? (
        <BarPopup
          key={selectedBarId}
          barId={selectedBarId}
          isFavorite={favoriteIds.includes(selectedBarId)}
          barsVersion={barsVersion}
          onToggleFavorite={onToggleFavorite}
          onRate={onRate}
          onConfirmPrice={onConfirmPrice}
          onReportPrice={onReportPrice}
          onDisablePrice={onDisablePrice}
          onNavigateToBar={onNavigateToBar}
          onClose={() => onSelectBar(null)}
        />
      ) : null}
      {/* Warstwa nad mapą. W nawigacji na telefonie w pionie obejmuje tylko część mapy między kartą
          a panelem od dołu, więc komunikaty, lista i kontrolki nie chowają się pod nimi (App.css) */}
      <div className="map-overlay">
        {/* Jedna kolumna komunikatów: kilka naraz układa się jeden pod drugim zamiast na sobie.
            Błąd ulubionych jest pierwszy, bo jako jedyny jest nad panelami i okienkiem baru; komunikaty mapy
            pod otwartą listą nie przesuwają go wtedy w dół */}
        <div className="map-messages">
          {favoriteError ? (
            <p className="favorite-error" role="alert">
              {favoriteError}
            </p>
          ) : null}
          {fetchError ? (
            <p className="map-fetch-error" role="alert">
              {fetchError}
            </p>
          ) : null}
          {barsLoading ? (
            <p className="map-status" role="status">
              Ładowanie barów…
            </p>
          ) : null}
          {noFavoritesVisible ? (
            <p className="map-status" role="status">
              Brak ulubionych barów
            </p>
          ) : null}
          {geoAlert ? (
            <p className="map-geo-alert" role="status">
              {geoAlert}
            </p>
          ) : null}
          {nearbyError ? (
            <p className="map-nearby-alert" role="status">
              {nearbyError}
            </p>
          ) : null}
        </div>
        <NearbyList
          open={nearbyOpen}
          bars={nearbyBars}
          onSelectBar={onSelectBar}
          onClose={() => setNearbyOpen(false)}
        />
        <div className="map-controls" aria-label="Kontrolki mapy">
          {/* Na telefonie grupy są rozdzielone jak w aplikacjach z mapami: u góry to, co pokazuje mapa,
              na dole przybliżenie i lokalizacja */}
          <div className="map-controls-group">
            <div className="map-mode-toggle" role="group" aria-label="Cena lub ocena">
              <button
                type="button"
                className="map-mode-toggle-btn"
                aria-pressed={mode === 'rating'}
                aria-label="Pokaż oceny"
                onClick={() => setMode('rating')}
              >
                <svg className="map-mode-toggle-star" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"
                    fill="currentColor"
                  />
                </svg>
              </button>
              <button
                type="button"
                className="map-mode-toggle-btn"
                aria-pressed={mode === 'price'}
                aria-label="Pokaż ceny"
                title="Ceny wybranego napoju"
                onClick={() => setMode('price')}
              >
                <svg className="map-mode-toggle-dollar" viewBox="0 0 24 24" aria-hidden="true">
                  <text
                    x="12"
                    y="18"
                    textAnchor="middle"
                    fontSize="18"
                    fontFamily="Inter, sans-serif"
                    fontWeight="700"
                    fill="currentColor"
                  >
                    $
                  </text>
                </svg>
              </button>
            </div>
            {mode === 'price' ? (
              <label className="map-drink-select">
                <span className="sr-only">Napój na mapie</span>
                <select
                  value={mapDrinkId ?? ''}
                  disabled={drinks.length === 0}
                  onChange={(event) => setSelectedDrinkId(Number(event.target.value))}
                >
                  {/* Pusty katalog: administrator wyłączył wszystkie napoje */}
                  {drinks.length === 0 ? <option value="">Brak napojów</option> : null}
                  {drinks.map((drink) => (
                    <option key={drink.id} value={drink.id}>
                      {drink.name} {drink.volume_ml} ml
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            <button
              className="map-favorites"
              type="button"
              aria-pressed={showOnlyFavorites}
              aria-label="Pokaż tylko ulubione"
              title="Tylko ulubione"
              // Ulubione ma tylko zalogowany użytkownik, więc gość trafia do logowania
              onClick={() => (loggedIn ? setOnlyFavorites((current) => !current) : onRequireLogin())}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path
                  d="M12 3.2 14.6 8.8 20.8 9.4 16.2 13.6 17.6 19.8 12 16.8 6.4 19.8 7.8 13.6 3.2 9.4 9.4 8.8 Z"
                  strokeWidth="2.5"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              </svg>
            </button>
          </div>
          <div className="map-controls-group">
            <button
              className="map-zoom"
              type="button"
              aria-label="Przybliż"
              onClick={() => mapRef.current?.zoomIn()}
            >
              +
            </button>
            <button
              className="map-zoom"
              type="button"
              aria-label="Oddal"
              onClick={() => mapRef.current?.zoomOut()}
            >
              −
            </button>
            <button
              className="map-locate"
              type="button"
              aria-label="Pokaż swoją lokalizację"
              data-tooltip="Pokaż swoją lokalizację"
              aria-busy={geoPending || undefined}
              disabled={geoPending}
              onClick={handleLocate}
            >
              <LocateCrosshairIcon />
            </button>
          </div>
        </div>
      </div>
    </section>
  )
}

export default MapScreen
