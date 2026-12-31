// Coordinates follow WGS84, times are UTC seconds. No guessed messages are stored.
export const rad = Math.PI / 180,
  Earth = 6371.0088
export const wrap = (a) => ((((a + 180) % 360) + 360) % 360) - 180
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
export function distance(a, b) {
  const d =
    Math.sin(((a.lat - b.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((a.lon - b.lon) * rad) / 2) ** 2
  return 2 * Earth * Math.asin(Math.sqrt(clamp(d, 0, 1)))
}
export const vector = (p) => {
  const a = p.lat * rad,
    b = p.lon * rad,
    c = Math.cos(a)
  return [c * Math.sin(b), Math.sin(a), c * Math.cos(b)]
}
export function interpolate(a, b, t) {
  const u = vector(a),
    v = vector(b),
    angle = Math.acos(clamp(u[0] * v[0] + u[1] * v[1] + u[2] * v[2], -1, 1))
  if (angle < 1e-6 || Math.PI - angle < 1e-6)
    return { lat: a.lat + (b.lat - a.lat) * t, lon: wrap(a.lon + wrap(b.lon - a.lon) * t) }
  const x = Math.sin((1 - t) * angle),
    y = Math.sin(t * angle)
  const [p, q, r] = u.map((e, i) => e * x + v[i] * y)
  return { lat: Math.atan2(q, Math.hypot(p, r)) / rad, lon: Math.atan2(p, r) / rad }
}
export function advance(p, dt) {
  if (!p.gs || p.dir == null || dt <= 0 || p.ground) return p
  const a = p.lat * rad,
    b = p.dir * rad,
    s = (p.gs * 1.852 * dt) / (3600 * Earth)
  const lat = Math.asin(
    clamp(Math.sin(a) * Math.cos(s) + Math.cos(a) * Math.sin(s) * Math.cos(b), -1, 1),
  )
  return {
    ...p,
    lat: lat / rad,
    lon: wrap(
      p.lon +
        Math.atan2(Math.sin(b) * Math.sin(s) * Math.cos(a), Math.cos(s) - Math.sin(a) * Math.sin(lat)) /
          rad,
    ),
  }
}
export function historic(groups) {
  const flights = []
  for (const [id, call, type, reg, entries] of groups) {
    const trail = entries.map(([at, lat, lon, alt, gs, dir, vs]) => ({ at, lat, lon, alt, gs, dir, vs }))
    const route =
      call === 'PIA758'
        ? {
            from: 'LHR',
            to: 'LHE',
            airline: 'Pakistan International Airlines',
            iata: 'PK758',
            via: 'adsbdb · callsign match',
          }
        : {}
    flights.push({ id, call, type, reg, ground: false, ...trail.at(-1), trail, ...route })
  }
  return flights
}
export function atTime(p, at) {
  const seq = p.trail
  if (!seq || seq.length < 2) return p
  const k = seq.findIndex((a) => a.at > at)
  if (k < 0) return p
  if (!k) return { ...p, ...seq[0] }
  const a = seq[k - 1],
    b = seq[k],
    t = clamp((at - a.at) / Math.max(0.001, b.at - a.at), 0, 1)
  const value = { ...p, ...a, ...interpolate(a, b, t), at }
  for (const key of ['gs', 'alt', 'vs', 'dir']) {
    if (a[key] != null && b[key] != null)
      value[key] = a[key] + t * (key === 'dir' ? wrap(b[key] - a[key]) : b[key] - a[key])
  }
  return value
}
const num = (n, lo, hi) => (typeof n === 'number' && Number.isFinite(n) && n >= lo && n <= hi ? n : null)
const str = (v, n = 16) => (typeof v === 'string' ? v.trim().slice(0, n) : '')
export function airlabsRows(rows, stamp) {
  if (!Array.isArray(rows))
    throw Error('The provider did not return flight data. Check the key or quota.')
  let flights = []
  for (const r of rows) {
    if (!r || num(r.lat, -90, 90) == null || num(r.lng, -180, 180) == null) continue
    const reg = str(r.reg_number),
      call = str(r.flight_icao) || str(r.flight_iata),
      id = (str(r.hex) || reg || call).toUpperCase()
    if (!/^[A-Z0-9-]{2,16}$/.test(id)) continue
    let at = num(r.updated, 1e9, 1e14)
    if (at > 1e11) at /= 1000
    const alt = num(r.alt, -500, 35000),
      speed = num(r.speed, 0, 3600)
    flights.push({
      id,
      call,
      reg,
      lat: r.lat,
      lon: r.lng,
      at: at || stamp,
      unknownAge: !at,
      alt: alt === null ? null : alt / 0.3048,
      gs: speed === null ? null : speed / 1.852,
      dir: num(r.dir, 0, 360),
      vs: null,
      type: str(r.aircraft_icao),
      ground: ['landed', 'on-ground', 'ground'].includes(r.status),
      squawk: str(r.squawk),
      from: str(r.dep_iata) || str(r.dep_icao),
      to: str(r.arr_iata) || str(r.arr_icao),
      iata: str(r.flight_iata),
      via: 'AirLabs',
    })
  }
  return flights
}
export function mergeFlights(store, flights, now, keep = 180) {
  for (let p of flights) {
    if (!p.id || !Number.isFinite(p.at) || p.at < now - keep || p.at > now + 75) continue
    const existing = store.get(p.id)
    if (existing && existing.at >= p.at) continue
    const sample = { lat: p.lat, lon: p.lon, at: p.at, gs: p.gs, dir: p.dir, alt: p.alt, vs: p.vs }
    const sane =
      existing && p.at - existing.at < 300 && distance(existing, p) < (p.at - existing.at) * 1.3 + 3
    const trail = sane ? existing.trail.filter((t) => p.at - t.at < 1800).slice(-159) : []
    store.set(p.id, { ...p, trail: [...trail, sample] })
  }
  for (let [id, p] of store) if (now - p.at > keep) store.delete(id)
}
export function currentFlight(p, clock) {
  if (p.unknownAge || clock - p.at > 27) return p
  return advance(p, clamp(clock - p.at, 0, 17))
}
export function airportData(a) {
  return a.map(([code, icao, lat, lon, city, name, country, major]) => ({
    code,
    icao,
    lat,
    lon,
    city,
    name,
    country,
    major,
    key: [code, icao, city, name, country].join(' ').toUpperCase(),
  }))
}
export const hubCodes =
  'LHR DXB LHE JFK FRA HND SIN DEL LAX GRU IST SYD BKK ICN JNB FCO HKG ISB ATL BOM DFW KHI MAD SEA MEX DOH YYZ CAI EZE CPH'.split(
    ' ',
  )
export const fmtTime = (s, zone = 'UTC') =>
  new Date(s * 1000).toLocaleTimeString('en-GB', { timeZone: zone, hourCycle: 'h23' })
export const fmtDate = (s) =>
  new Date(s * 1000).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  })
export const ident = (p) => p.call || p.reg || p.id
export function getRoute(p) {
  const from = p?.origin,
    to = p?.destination
  if (!from || !to) throw Error('Route unavailable for this callsign.')
  return {
    from: str(from.iata_code || from.icao_code),
    to: str(to.iata_code || to.icao_code),
    airline: str(p.airline?.name, 65),
    iata: str(p.callsign_iata),
    via: 'adsbdb · callsign match',
  }
}
