// Wyszukiwanie adresów przez Nominatim (w dev przez proxy Vite, żeby uniknąć CORS i wymogu User-Agent).
export async function searchAddresses(query) {
  const trimmed = query.trim()
  if (trimmed.length < 2) {
    return []
  }

  const params = new URLSearchParams({
    q: trimmed,
    format: 'json',
    limit: '5',
    countrycodes: 'pl',
    viewbox: '16.78,51.22,17.22,51.03',
    bounded: '1',
  })

  try {
    const response = await fetch(`/nominatim/search?${params}`)
    if (!response.ok) {
      return []
    }
    const data = await response.json()
    if (!Array.isArray(data)) {
      return []
    }
    return data
      .map((item) => ({
        label: item.display_name,
        lat: parseFloat(item.lat),
        lon: parseFloat(item.lon),
        kind: 'address',
      }))
      .filter((item) => Number.isFinite(item.lat) && Number.isFinite(item.lon))
  } catch {
    return []
  }
}