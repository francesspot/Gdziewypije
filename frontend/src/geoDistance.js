// Elipsoida WGS84, ta sama co w PostGIS dla geography(Point, 4326). Dzięki temu Lista pokazuje
// te same odległości co panel „W pobliżu”, w którym liczy je baza (ST_Distance, Q1).
const WGS84_A = 6_378_137 // półoś równikowa w metrach
const WGS84_F = 1 / 298.257223563 // spłaszczenie
const WGS84_E2 = WGS84_F * (2 - WGS84_F) // kwadrat mimośrodu

function toRadians(deg) {
  return (deg * Math.PI) / 180
}

/**
 * Odległość w linii prostej w metrach.
 * Na odległościach w obrębie miasta powierzchnię elipsoidy można traktować jak płaszczyznę:
 * przesunięcie na północ i na wschód liczy się z promieni krzywizny elipsoidy w danym miejscu,
 * a odległość to przeciwprostokątna. W obrębie Wrocławia wynik różni się od ST_Distance o mniej niż 1 cm.
 */
export function distanceMeters(lat1, lon1, lat2, lon2) {
  const φ = toRadians((lat1 + lat2) / 2)
  const w = Math.sqrt(1 - WGS84_E2 * Math.sin(φ) ** 2)
  // Promień krzywizny południka (kierunek północ–południe) i w kierunku wschód–zachód
  const meridianRadius = (WGS84_A * (1 - WGS84_E2)) / w ** 3
  const primeVerticalRadius = WGS84_A / w

  const north = meridianRadius * toRadians(lat2 - lat1)
  const east = primeVerticalRadius * Math.cos(φ) * toRadians(lon2 - lon1)
  return Math.hypot(north, east)
}

export function formatDistanceMeters(distanceM) {
  if (distanceM < 1000) {
    return `${Math.round(distanceM)} m`
  }
  return `${(distanceM / 1000).toLocaleString('pl-PL', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })} km`
}
