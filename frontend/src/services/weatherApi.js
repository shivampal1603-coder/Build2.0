const WEATHER_CODE_LABELS = {
  0: 'Clear Sky',
  1: 'Mainly Clear',
  2: 'Partly Cloudy',
  3: 'Overcast',
  45: 'Fog',
  48: 'Dense Fog',
  51: 'Light Drizzle',
  53: 'Moderate Drizzle',
  55: 'Dense Drizzle',
  61: 'Light Rain',
  63: 'Moderate Rain',
  65: 'Heavy Rain',
  71: 'Light Snow',
  80: 'Rain Showers',
  81: 'Moderate Showers',
  82: 'Violent Showers',
  95: 'Thunderstorm',
  96: 'Thunderstorm + Hail',
  99: 'Severe Thunderstorm',
};

export async function fetchCityWeather(lat, lon, signal) {
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(lat)}` +
    `&longitude=${encodeURIComponent(lon)}` +
    `&current=temperature_2m,precipitation,rain,weather_code,wind_speed_10m` +
    `&hourly=visibility,precipitation_probability&timezone=Asia%2FKolkata`;

  const res = await fetch(url, { signal });
  if (!res.ok) {
    throw new Error(`Open-Meteo HTTP ${res.status}`);
  }
  const data = await res.json();
  const current = data.current || {};
  const hourly = data.hourly || {};
  const times = hourly.time || [];
  const visList = hourly.visibility || [];
  const probList = hourly.precipitation_probability || [];

  const currentHourPrefix = (current.time || '').slice(0, 13);
  let startIdx = times.findIndex((t) => t.startsWith(currentHourPrefix));
  if (startIdx < 0) startIdx = 0;

  const currentVisMeters = visList[startIdx] ?? visList[0] ?? 10000;
  const forecast6h = times.slice(startIdx, startIdx + 6).map((t, offset) => {
    const idx = startIdx + offset;
    return {
      timeLabel: t.slice(11, 16),
      visibilityKm: Number(((visList[idx] ?? 10000) / 1000).toFixed(1)),
      precipProb: probList[idx] ?? 0,
    };
  });

  const weatherCode = current.weather_code ?? 0;

  return {
    temperatureC: Number((current.temperature_2m ?? 0).toFixed(1)),
    rainMm: Number((current.rain ?? current.precipitation ?? 0).toFixed(1)),
    precipitationMm: Number((current.precipitation ?? 0).toFixed(1)),
    windSpeedKmh: Number((current.wind_speed_10m ?? 0).toFixed(1)),
    visibilityKm: Number((currentVisMeters / 1000).toFixed(1)),
    weatherCode,
    conditionLabel: WEATHER_CODE_LABELS[weatherCode] || 'Mixed Conditions',
    forecast6h,
    fetchedAt: new Date().toISOString(),
  };
}
