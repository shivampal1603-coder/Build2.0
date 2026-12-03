export async function searchIndianPlaces(query, signal) {
  const trimmed = (query || '').trim();
  if (trimmed.length < 2) return [];

  const url =
    `https://nominatim.openstreetmap.org/search?format=json&countrycodes=in&limit=5&addressdetails=1` +
    `&q=${encodeURIComponent(trimmed)}`;

  const res = await fetch(url, {
    signal,
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) {
    throw new Error(`Nominatim HTTP ${res.status}`);
  }
  const items = await res.json();
  return items.map((item) => {
    const parts = (item.display_name || '').split(',').map((s) => s.trim());
    const shortLabel = parts.slice(0, 3).join(', ');
    return {
      id: String(item.place_id),
      label: shortLabel || item.display_name,
      fullLabel: item.display_name,
      lat: Number(item.lat),
      lon: Number(item.lon),
      type: item.type || item.class || 'place',
    };
  });
}

export async function reverseGeocodeIndia(lat, lon, signal) {
  const url =
    `https://nominatim.openstreetmap.org/reverse?format=json&lat=${encodeURIComponent(lat)}` +
    `&lon=${encodeURIComponent(lon)}&zoom=16`;

  try {
    const res = await fetch(url, {
      signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const parts = (data.display_name || '').split(',').map((s) => s.trim());
    return parts.slice(0, 3).join(', ') || `${lat.toFixed(4)}, ${lon.toFixed(4)}`;
  } catch {
    return `${lat.toFixed(4)}, ${lon.toFixed(4)}`;
  }
}

export async function fetchOsrmRoutes(origin, destination, waypoints = [], signal) {
  if (!origin || !destination) return [];

  const points = [origin, ...waypoints, destination];
  const coordStr = points.map((p) => `${p.lon.toFixed(6)},${p.lat.toFixed(6)}`).join(';');
  const alternativesParam = waypoints.length === 0 ? 'true' : 'false';
  const url =
    `https://router.project-osrm.org/route/v1/driving/${coordStr}` +
    `?overview=full&geometries=geojson&alternatives=${alternativesParam}`;

  const res = await fetch(url, { signal });
  if (!res.ok) {
    throw new Error(`OSRM HTTP ${res.status}`);
  }
  const data = await res.json();
  if (data.code !== 'Ok' || !Array.isArray(data.routes)) {
    throw new Error(data.message || 'No road route found');
  }

  return data.routes.map((route, idx) => ({
    id: waypoints.length > 0 ? `detour-${idx}` : `osrm-${idx}`,
    isDetour: waypoints.length > 0,
    distanceMeters: route.distance,
    durationSeconds: route.duration,
    coordinates: route.geometry.coordinates.map(([lon, lat]) => [lat, lon]),
  }));
}
