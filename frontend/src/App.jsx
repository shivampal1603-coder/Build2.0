import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { INDIAN_CITY_PRESETS } from './data/cities';
import { fetchCityWeather } from './services/weatherApi';
import { fetchOsrmRoutes, reverseGeocodeIndia } from './services/geoRoutingApi';
import {
  computeDetourWaypoint,
  rankAndSelectRoutes,
} from './engine/routeRiskEngine';
import TopBar from './components/TopBar';
import CityMap from './components/CityMap';
import DriverSidebar from './components/DriverSidebar';
import ControlRoomSidebar from './components/ControlRoomSidebar';
import AlertToast from './components/AlertToast';

export default function App() {
  const initialCity = INDIAN_CITY_PRESETS[0];

  const [activeCity, setActiveCity] = useState(initialCity);
  const [focusPoint, setFocusPoint] = useState(null);
  const [roleMode, setRoleMode] = useState('driver');
  const [sidebarOpen, setSidebarOpen] = useState(true);

  const [weather, setWeather] = useState(null);
  const [weatherLoading, setWeatherLoading] = useState(false);

  const [origin, setOrigin] = useState(initialCity.defaultOrigin);
  const [destination, setDestination] = useState(initialCity.defaultDest);

  const [disruptions, setDisruptions] = useState(initialCity.sampleDisruptions);
  const [dismissedAlertIds, setDismissedAlertIds] = useState([]);

  const [trafficFeed, setTrafficFeed] = useState({
    vehicleCount: 18,
    density: 'Moderate',
    accidentFlag: false,
    suddenStopFlag: true,
    sourceMode: 'Built-in Feed',
  });

  const [rawRoutes, setRawRoutes] = useState([]);
  const [routingLoading, setRoutingLoading] = useState(false);
  const [routingError, setRoutingError] = useState('');
  const [selectedRouteId, setSelectedRouteId] = useState(null);

  const [dispatchRoute, setDispatchRoute] = useState(null);
  const [pinMode, setPinMode] = useState(null);
  const [pendingHazardPin, setPendingHazardPin] = useState(null);

  // Webcam / Camera state
  const [cameraLocation, setCameraLocation] = useState({
    lat: initialCity.lat + 0.005,
    lon: initialCity.lon + 0.005,
  });
  const [autoRerouteEnabled, setAutoRerouteEnabled] = useState(false);

  // Fetch Open-Meteo live weather when city changes
  useEffect(() => {
    const controller = new AbortController();
    setWeatherLoading(true);
    fetchCityWeather(activeCity.lat, activeCity.lon, controller.signal)
      .then((data) => setWeather(data))
      .catch(() => {})
      .finally(() => setWeatherLoading(false));

    return () => controller.abort();
  }, [activeCity.lat, activeCity.lon]);

  // Fetch OSRM routes + automatic hazard detour when origin/destination or active disruptions change
  useEffect(() => {
    if (!origin || !destination) {
      setRawRoutes([]);
      return undefined;
    }

    const controller = new AbortController();
    setRoutingLoading(true);
    setRoutingError('');

    async function loadRoutes() {
      try {
        const baseRoutes = await fetchOsrmRoutes(origin, destination, [], controller.signal);
        const initialEval = rankAndSelectRoutes(baseRoutes, disruptions, weather, trafficFeed);

        let combinedRoutes = [...baseRoutes];
        // If even the best OSRM route is compromised, compute a perpendicular detour waypoint
        if (initialEval.recommended?.isCompromised && initialEval.recommended.intersectingHazards[0]) {
          const primaryHazard = initialEval.recommended.intersectingHazards[0];
          const waypoint = computeDetourWaypoint(origin, destination, primaryHazard);
          try {
            const detourRoutes = await fetchOsrmRoutes(
              origin,
              destination,
              [waypoint],
              controller.signal
            );
            combinedRoutes = [...combinedRoutes, ...detourRoutes];
          } catch {
            // Keep base routes if detour query fails
          }
        }

        setRawRoutes(combinedRoutes);
      } catch (err) {
        if (err.name !== 'AbortError') {
          setRoutingError(err.message || 'Unable to fetch OSRM road route');
          setRawRoutes([]);
        }
      } finally {
        setRoutingLoading(false);
      }
    }

    loadRoutes();
    return () => controller.abort();
  }, [origin?.lat, origin?.lon, destination?.lat, destination?.lon, disruptions]);

  // Evaluate route risk whenever weather, trafficFeed, disruptions, or rawRoutes update
  const routeAnalysis = useMemo(
    () => rankAndSelectRoutes(rawRoutes, disruptions, weather, trafficFeed),
    [rawRoutes, disruptions, weather, trafficFeed]
  );

  useEffect(() => {
    if (routeAnalysis.recommended) {
      setSelectedRouteId(routeAnalysis.recommended.id);
    }
  }, [routeAnalysis.recommended?.id]);

  const handleSelectCity = (city) => {
    setActiveCity(city);
    setOrigin(city.defaultOrigin || null);
    setDestination(city.defaultDest || null);
    setDisruptions(city.sampleDisruptions || []);
    setDismissedAlertIds([]);
    setDispatchRoute(null);
    setPendingHazardPin(null);
    setPinMode(null);
    // Reset camera location to new city center
    setCameraLocation({
      lat: city.lat + 0.005,
      lon: city.lon + 0.005,
    });
  };

  const handleMapClick = async (lat, lon) => {
    if (pinMode === 'hazard') {
      setPendingHazardPin({ lat, lon });
      setPinMode(null);
      return;
    }

    const label = await reverseGeocodeIndia(lat, lon);
    if (pinMode === 'origin') {
      setOrigin({ label, lat, lon });
    } else if (pinMode === 'destination') {
      setDestination({ label, lat, lon });
    }
    setPinMode(null);
  };

  const handleSwapEndpoints = () => {
    setOrigin(destination);
    setDestination(origin);
  };

  const handleTriggerCameraAlert = (feed) => {
    const newAlert = {
      id: `cam-${Date.now()}`,
      title: `Camera AI: ${feed.density} Congestion (${feed.vehicleCount} vehicles)`,
      category: 'accident',
      severity: feed.accidentFlag ? 'Critical' : 'Moderate',
      lat: activeCity.lat + 0.008,
      lon: activeCity.lon + 0.008,
      radiusMeters: 600,
      activeWindow: 'Live Camera Trigger',
      active: true,
      source: feed.sourceMode,
    };
    setDisruptions((prev) => [newAlert, ...prev]);
  };

  // Webcam alert handler - creates disruption at camera location and triggers reroute
  const handleWebcamAlert = (alertData) => {
    const newAlert = {
      id: `webcam-${Date.now()}`,
      title: `Webcam Alert: ${alertData.reason || `${alertData.density} congestion detected`}`,
      category: alertData.accidentFlag ? 'accident' : 'road_condition',
      severity: alertData.accidentFlag || alertData.density === 'Heavy' ? 'Critical' : 'Moderate',
      lat: cameraLocation.lat,
      lon: cameraLocation.lon,
      radiusMeters: 500,
      activeWindow: 'Live Webcam Detection',
      active: true,
      source: `Live Webcam (${alertData.sourceMode || 'Webcam'})`,
      vehicleCount: alertData.vehicleCount,
      density: alertData.density,
    };
    setDisruptions((prev) => [newAlert, ...prev]);
    setFocusPoint({ lat: cameraLocation.lat, lon: cameraLocation.lon });
  };

  const handleDispatchPriorityUnit = async (hazard) => {
    const patrolHub = { lat: activeCity.lat, lon: activeCity.lon, label: 'Patrol HQ' };
    try {
      const routes = await fetchOsrmRoutes(patrolHub, { lat: hazard.lat, lon: hazard.lon });
      if (routes.length > 0) {
        setDispatchRoute(routes[0]);
        setFocusPoint({ lat: hazard.lat, lon: hazard.lon });
      }
    } catch {
      // ignore
    }
  };

  const handleCameraLocationChange = (lat, lon) => {
    setCameraLocation({ lat, lon });
  };

  const handleAutoRerouteToggle = () => {
    setAutoRerouteEnabled((prev) => !prev);
  };

  const activeAlerts = useMemo(
    () =>
      disruptions.filter(
        (d) =>
          d.active !== false &&
          (d.severity === 'Critical' || d.category === 'accident' || d.category === 'environment') &&
          !dismissedAlertIds.includes(d.id)
      ),
    [disruptions, dismissedAlertIds]
  );

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-[#090E1A] text-[#F8FAFC]">
      <TopBar
        activeCity={activeCity}
        onSelectCity={handleSelectCity}
        weather={weather}
        weatherLoading={weatherLoading}
        roleMode={roleMode}
        onRoleChange={setRoleMode}
        sidebarOpen={sidebarOpen}
        onToggleSidebar={() => setSidebarOpen((p) => !p)}
      />

      <div className="flex-1 flex min-h-0 relative">
        <AnimatePresence mode="wait">
          {sidebarOpen && (
            <motion.div
              initial={{ x: -24, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: -24, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 300, damping: 30 }}
              className="relative z-20"
            >
              {roleMode === 'driver' ? (
                <DriverSidebar
                  origin={origin}
                  destination={destination}
                  onSetOrigin={setOrigin}
                  onSetDestination={setDestination}
                  onSwapEndpoints={handleSwapEndpoints}
                  pinMode={pinMode}
                  onTogglePinMode={setPinMode}
                  routeAnalysis={routeAnalysis}
                  routingLoading={routingLoading}
                  routingError={routingError}
                  selectedRouteId={selectedRouteId}
                  onSelectRoute={setSelectedRouteId}
                  weather={weather}
                  trafficFeed={trafficFeed}
                />
              ) : (
                <ControlRoomSidebar
                  activeCity={activeCity}
                  trafficFeed={trafficFeed}
                  onUpdateTrafficFeed={setTrafficFeed}
                  onTriggerCameraAlert={handleTriggerCameraAlert}
                  disruptions={disruptions}
                  onAddDisruption={(d) => setDisruptions((prev) => [d, ...prev])}
                  onToggleDisruption={(id) =>
                    setDisruptions((prev) =>
                      prev.map((d) => (d.id === id ? { ...d, active: d.active === false } : d))
                    )
                  }
                  onDeleteDisruption={(id) =>
                    setDisruptions((prev) => prev.filter((d) => d.id !== id))
                  }
                  onDispatchPriorityUnit={handleDispatchPriorityUnit}
                  dispatchInfo={dispatchRoute}
                  pinMode={pinMode}
                  onTogglePinMode={setPinMode}
                  pendingHazardPin={pendingHazardPin}
                  cameraLocation={cameraLocation}
                  onCameraLocationChange={handleCameraLocationChange}
                  autoRerouteEnabled={autoRerouteEnabled}
                  onAutoRerouteToggle={handleAutoRerouteToggle}
                  onWebcamAlert={handleWebcamAlert}
                />
              )}
            </motion.div>
          )}
        </AnimatePresence>

        <main className="flex-1 h-full relative min-w-0">
          <AlertToast
            alerts={activeAlerts}
            onDismiss={(id) => setDismissedAlertIds((prev) => [...prev, id])}
            onFocusAlert={(alert) => setFocusPoint({ lat: alert.lat, lon: alert.lon })}
          />

          <CityMap
            cityCenter={activeCity}
            focusPoint={focusPoint}
            origin={origin}
            destination={destination}
            routes={routeAnalysis.all}
            recommendedRouteId={selectedRouteId}
            disruptions={disruptions}
            dispatchRoute={dispatchRoute}
            pinMode={pinMode}
            pendingHazardPin={pendingHazardPin}
            onMapClick={handleMapClick}
          />
        </main>
      </div>
    </div>
  );
}