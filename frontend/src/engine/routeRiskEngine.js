export const DISRUPTION_CATEGORIES = {
  accident: {
    id: 'accident',
    label: 'Accident',
    color: '#B91C1C',
    bg: '#FEF2F2',
    border: '#FECACA',
    baseRisk: 34,
    delayMultiplier: 0.48,
  },
  environment: {
    id: 'environment',
    label: 'Environment Emergency',
    color: '#B45309',
    bg: '#FFFBEB',
    border: '#FDE68A',
    baseRisk: 28,
    delayMultiplier: 0.36,
  },
  road_condition: {
    id: 'road_condition',
    label: 'Road Condition',
    color: '#9A3412',
    bg: '#FFF7ED',
    border: '#FED7AA',
    baseRisk: 22,
    delayMultiplier: 0.3,
  },
  protest: {
    id: 'protest',
    label: 'Protest / Blockade',
    color: '#B91C1C',
    bg: '#FEF2F2',
    border: '#FECACA',
    baseRisk: 32,
    delayMultiplier: 0.55,
  },
  rally: {
    id: 'rally',
    label: 'Festive / Official Rally',
    color: '#4338CA',
    bg: '#EEF2FF',
    border: '#C7D2FE',
    baseRisk: 24,
    delayMultiplier: 0.35,
  },
};

const EARTH_RADIUS_M = 6371000;
const toRad = (deg) => (deg * Math.PI) / 180;

export function haversineMeters(lat1, lon1, lat2, lon2) {
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Equirectangular local projection distance from point P to segment AB in meters.
 */
export function pointToSegmentMeters(pLat, pLon, aLat, aLon, bLat, bLon) {
  const cosLat = Math.cos(toRad(pLat));
  const mPerDegLat = 111132.92;
  const mPerDegLon = 111412.84 * cosLat;

  const ax = (aLon - pLon) * mPerDegLon;
  const ay = (aLat - pLat) * mPerDegLat;
  const bx = (bLon - pLon) * mPerDegLon;
  const by = (bLat - pLat) * mPerDegLat;

  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(ax, ay);

  const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / lenSq));
  const projX = ax + t * dx;
  const projY = ay + t * dy;
  return Math.hypot(projX, projY);
}

export function distanceToPolylineMeters(lat, lon, coordinates) {
  if (!coordinates || coordinates.length === 0) return Infinity;
  if (coordinates.length === 1) {
    return haversineMeters(lat, lon, coordinates[0][0], coordinates[0][1]);
  }
  let minMeters = Infinity;
  for (let i = 0; i < coordinates.length - 1; i += 1) {
    const [aLat, aLon] = coordinates[i];
    const [bLat, bLon] = coordinates[i + 1];
    const dist = pointToSegmentMeters(lat, lon, aLat, aLon, bLat, bLon);
    if (dist < minMeters) minMeters = dist;
  }
  return minMeters;
}

const SEVERITY_FACTOR = {
  Low: 0.65,
  Moderate: 1.0,
  Critical: 1.45,
};

export function evaluateRouteRisk(route, disruptions = [], weather = null, trafficFeed = null) {
  const activeDisruptions = disruptions.filter((d) => d.active !== false);
  const intersectingHazards = [];
  const avoidedHazards = [];

  let hazardRiskPoints = 0;
  let hazardDelaySec = 0;

  for (const hazard of activeDisruptions) {
    const distM = distanceToPolylineMeters(hazard.lat, hazard.lon, route.coordinates);
    if (distM <= hazard.radiusMeters) {
      intersectingHazards.push({ ...hazard, closestMeters: Math.round(distM) });
      const cat = DISRUPTION_CATEGORIES[hazard.category] || DISRUPTION_CATEGORIES.accident;
      const sev = SEVERITY_FACTOR[hazard.severity] || 1.0;
      hazardRiskPoints += cat.baseRisk * sev;
      hazardDelaySec += Math.round(route.durationSeconds * cat.delayMultiplier * sev);
    } else {
      avoidedHazards.push(hazard);
    }
  }

  // Live Open-Meteo weather penalty
  let weatherRiskPoints = 0;
  let weatherDelayFactor = 0;
  if (weather) {
    if (weather.rainMm >= 7) {
      weatherRiskPoints += 18;
      weatherDelayFactor += 0.18;
    } else if (weather.rainMm >= 1.5) {
      weatherRiskPoints += 10;
      weatherDelayFactor += 0.09;
    }

    if (weather.visibilityKm <= 1.5) {
      weatherRiskPoints += 16;
      weatherDelayFactor += 0.16;
    } else if (weather.visibilityKm <= 4.0) {
      weatherRiskPoints += 7;
      weatherDelayFactor += 0.06;
    }

    if (weather.windSpeedKmh >= 40) {
      weatherRiskPoints += 6;
      weatherDelayFactor += 0.05;
    }
  }

  // Live Traffic Camera AI Feed penalty
  let trafficRiskPoints = 0;
  let trafficDelayFactor = 0;
  if (trafficFeed) {
    if (trafficFeed.density === 'Heavy') {
      trafficRiskPoints += 18;
      trafficDelayFactor += 0.24;
    } else if (trafficFeed.density === 'Moderate') {
      trafficRiskPoints += 9;
      trafficDelayFactor += 0.1;
    } else {
      trafficRiskPoints += 2;
    }

    if (trafficFeed.accidentFlag) {
      trafficRiskPoints += 12;
      trafficDelayFactor += 0.12;
    } else if (trafficFeed.suddenStopFlag) {
      trafficRiskPoints += 5;
      trafficDelayFactor += 0.05;
    }
  }

  const weatherDelaySec = Math.round(route.durationSeconds * weatherDelayFactor);
  const trafficDelaySec = Math.round(route.durationSeconds * trafficDelayFactor);
  const totalDelaySec = hazardDelaySec + weatherDelaySec + trafficDelaySec;

  const rawScore = Math.round(hazardRiskPoints + weatherRiskPoints + trafficRiskPoints);
  const riskScore = Math.max(0, Math.min(100, rawScore));

  let riskLevel = 'Clear';
  if (riskScore >= 55 || intersectingHazards.some((h) => h.severity === 'Critical')) {
    riskLevel = 'Critical';
  } else if (riskScore >= 25 || intersectingHazards.length > 0) {
    riskLevel = 'Moderate';
  }

  return {
    ...route,
    riskScore,
    riskLevel,
    isCompromised: intersectingHazards.length > 0,
    adjustedDurationSec: Math.round(route.durationSeconds + totalDelaySec),
    delaySec: totalDelaySec,
    intersectingHazards,
    avoidedHazards,
    breakdown: {
      hazardRisk: Math.round(hazardRiskPoints),
      weatherRisk: Math.round(weatherRiskPoints),
      trafficRisk: Math.round(trafficRiskPoints),
    },
  };
}

/**
 * Computes a perpendicular detour waypoint outside a hazard's radius when all direct OSRM
 * alternatives pass through the hazard.
 */
export function computeDetourWaypoint(origin, destination, hazard) {
  const cosLat = Math.cos(toRad(hazard.lat));
  const mPerDegLat = 111132.92;
  const mPerDegLon = 111412.84 * cosLat;

  const dx = (destination.lon - origin.lon) * mPerDegLon;
  const dy = (destination.lat - origin.lat) * mPerDegLat;
  const len = Math.hypot(dx, dy) || 1;

  // Unit perpendicular vector
  const px = -dy / len;
  const py = dx / len;
  const offsetMeters = Math.max(900, hazard.radiusMeters * 1.45);

  return {
    lat: hazard.lat + (py * offsetMeters) / mPerDegLat,
    lon: hazard.lon + (px * offsetMeters) / mPerDegLon,
  };
}

export function rankAndSelectRoutes(routes, disruptions, weather, trafficFeed) {
  const evaluated = routes.map((r) => evaluateRouteRisk(r, disruptions, weather, trafficFeed));
  if (evaluated.length === 0) {
    return { recommended: null, direct: null, all: [] };
  }

  const direct = evaluated[0];
  const sorted = [...evaluated].sort((a, b) => {
    // Prefer non-compromised routes first, then lowest combined cost (adjusted ETA + risk weight)
    if (a.isCompromised !== b.isCompromised) return a.isCompromised ? 1 : -1;
    const costA = a.adjustedDurationSec + a.riskScore * 18;
    const costB = b.adjustedDurationSec + b.riskScore * 18;
    return costA - costB;
  });

  return {
    recommended: sorted[0],
    direct,
    all: evaluated,
  };
}
