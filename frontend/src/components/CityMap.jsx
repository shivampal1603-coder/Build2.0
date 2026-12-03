import { useEffect, useRef } from 'react';
import L from 'leaflet';
import {
  Circle,
  MapContainer,
  Marker,
  Polyline,
  Popup,
  TileLayer,
  useMap,
  useMapEvents,
} from 'react-leaflet';
import { DISRUPTION_CATEGORIES } from '../engine/routeRiskEngine';

function createPinIcon(label, bgColor, textColor = '#FFFFFF') {
  return L.divIcon({
    className: '',
    html: `<div style="display:flex;align-items:center;justify-content:center;min-width:28px;height:28px;padding:0 8px;border-radius:6px;background:${bgColor};color:${textColor};border:2px solid #FFFFFF;box-shadow:0 4px 12px rgba(15,23,42,0.35);font-family:'JetBrains Mono',monospace;font-size:11px;font-weight:700;white-space:nowrap;">${label}</div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  });
}

function createHazardPinIcon(category, isActive = true) {
  const cat = DISRUPTION_CATEGORIES[category] || DISRUPTION_CATEGORIES.accident;
  const opacity = isActive ? 1 : 0.5;
  return L.divIcon({
    className: 'hazard-marker',
    html: `
      <div style="position:relative;display:flex;flex-direction:column;align-items:center;">
        <div class="hazard-radar-ring" style="
          position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);
          width:48px;height:48px;border-radius:50%;
          border:2px solid ${cat.color};
          opacity:${isActive ? 0.6 : 0.2};
          pointer-events:none;
        "></div>
        <div style="
          position:relative;z-index:1;
          display:flex;align-items:center;justify-content:center;
          min-width:32px;height:32px;padding:0 10px;border-radius:8px;
          background:${cat.color};color:#FFFFFF;
          border:2px solid #FFFFFF;
          box-shadow:0 4px 16px rgba(0,0,0,0.4);
          font-family:'JetBrains Mono',monospace;font-size:11px;font-weight:700;
          white-space:nowrap;
        ">!</div>
      </div>
    `,
    iconSize: [48, 48],
    iconAnchor: [24, 24],
  });
}

function MapViewportController({ center, zoom, focusPoint }) {
  const map = useMap();

  useEffect(() => {
    if (center) {
      map.setView([center.lat, center.lon], zoom || 12, { animate: true, duration: 0.8 });
    }
  }, [center?.lat, center?.lon, zoom, map]);

  useEffect(() => {
    if (focusPoint) {
      map.setView([focusPoint.lat, focusPoint.lon], 14, { animate: true, duration: 0.8 });
    }
  }, [focusPoint, map]);

  return null;
}

function MapClickHandler({ pinMode, onMapClick }) {
  useMapEvents({
    click(e) {
      if (pinMode && onMapClick) {
        onMapClick(e.latlng.lat, e.latlng.lng);
      }
    },
  });
  return null;
}

function RoutePolyline({ route, isRecommended, isCompromised, isDetour }) {
  const coordinates = route.coordinates;

  if (isRecommended) {
    return (
      <>
        <Polyline
          positions={coordinates}
          pathOptions={{
            color: isCompromised ? '#F59E0B' : '#10B981',
            weight: 7,
            opacity: 0.35,
            lineCap: 'round',
            lineJoin: 'round',
          }}
        />
        <Polyline
          positions={coordinates}
          pathOptions={{
            color: isCompromised ? '#F59E0B' : '#10B981',
            weight: 4.5,
            opacity: 0.95,
            lineCap: 'round',
            lineJoin: 'round',
          }}
        />
      </>
    );
  }

  return (
    <Polyline
      positions={coordinates}
      pathOptions={{
        color: isCompromised ? '#EF4444' : '#64748B',
        weight: isDetour ? 4.5 : 4,
        opacity: 0.65,
        dashArray: isDetour ? '8, 6' : '10, 8',
        lineCap: 'round',
        lineJoin: 'round',
      }}
    />
  );
}

function DispatchRoutePolyline({ route }) {
  return (
    <Polyline
      positions={route.coordinates}
      pathOptions={{
        color: '#0EA5E9',
        weight: 5,
        opacity: 0.85,
        dashArray: '8, 6',
        lineCap: 'round',
        lineJoin: 'round',
        className: 'animate-pulse-glow',
      }}
    />
  );
}

function HazardCircle({ hazard }) {
  const cat = DISRUPTION_CATEGORIES[hazard.category] || DISRUPTION_CATEGORIES.accident;
  const isActive = hazard.active !== false;

  return (
    <Circle
      center={[hazard.lat, hazard.lon]}
      radius={hazard.radiusMeters}
      pathOptions={{
        color: cat.color,
        fillColor: cat.color,
        fillOpacity: isActive ? 0.12 : 0.06,
        weight: isActive ? 1.5 : 1,
        dashArray: isActive ? undefined : '6, 6',
        className: isActive ? 'hazard-circle' : '',
      }}
    />
  );
}

function HazardMarker({ hazard }) {
  const cat = DISRUPTION_CATEGORIES[hazard.category] || DISRUPTION_CATEGORIES.accident;
  const isActive = hazard.active !== false;

  return (
    <Marker
      position={[hazard.lat, hazard.lon]}
      icon={createHazardPinIcon(hazard.category, isActive)}
      zIndexOffset={1000}
    >
      <Popup
        className="leaflet-popup-custom"
        closeButton={true}
        autoClose={false}
        closeOnClick={false}
      >
        <div className="text-[12px] min-w-[200px] text-[#F8FAFC]">
          <div className="font-semibold mb-1">{hazard.title}</div>
          <div className="text-[11px] text-[#94A3B8] mb-1 flex items-center gap-1">
            <span
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold border"
              style={{
                backgroundColor: cat.bg,
                borderColor: cat.border,
                color: cat.color,
              }}
            >
              {cat.label} \u00b7 {hazard.severity}
            </span>
          </div>
          <div className="text-[11px] font-mono-tabular text-[#94A3B8]">
            Radius: {hazard.radiusMeters}m \u00b7 {hazard.activeWindow}
          </div>
          <div className="text-[10px] text-[#64748B] mt-1">
            Source: {hazard.source}
          </div>
        </div>
      </Popup>
    </Marker>
  );
}

function OriginMarker({ origin }) {
  return (
    <Marker position={[origin.lat, origin.lon]} icon={createPinIcon('A', '#0EA5E9')} zIndexOffset={2000}>
      <Popup className="leaflet-popup-custom">
        <div className="text-[12px] text-[#F8FAFC]">
          <span className="font-semibold">Origin:</span> {origin.label}
        </div>
      </Popup>
    </Marker>
  );
}

function DestinationMarker({ destination }) {
  return (
    <Marker position={[destination.lat, destination.lon]} icon={createPinIcon('B', '#10B981')} zIndexOffset={2000}>
      <Popup className="leaflet-popup-custom">
        <div className="text-[12px] text-[#F8FAFC]">
          <span className="font-semibold">Destination:</span> {destination.label}
        </div>
      </Popup>
    </Marker>
  );
}

function PendingHazardMarker({ pendingHazardPin }) {
  return (
    <Marker
      position={[pendingHazardPin.lat, pendingHazardPin.lon]}
      icon={L.divIcon({
        className: '',
        html: `<div style="display:flex;align-items:center;justify-content:center;min-width:40px;height:32px;padding:0 10px;border-radius:8px;background:#F59E0B;color:#FFFFFF;border:2px solid #FFFFFF;box-shadow:0 4px 16px rgba(0,0,0,0.35);font-family:'JetBrains Mono',monospace;font-size:11px;font-weight:700;white-space:nowrap;animation:pulse-glow 2s ease-in-out infinite;">NEW</div>`,
        iconSize: [40, 32],
        iconAnchor: [20, 16],
      })}
    />
  );
}

export default function CityMap({
  cityCenter,
  focusPoint,
  origin,
  destination,
  routes,
  recommendedRouteId,
  disruptions,
  dispatchRoute,
  pinMode,
  pendingHazardPin,
  onMapClick,
}) {
  const activeDisruptions = disruptions.filter((d) => d.active !== false);

  const tileLayerRef = useRef(null);

  useEffect(() => {
    if (tileLayerRef.current) {
      tileLayerRef.current.setUrl('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png');
    }
  }, []);

  return (
    <div className={`relative w-full h-full ${pinMode ? 'cursor-crosshair' : ''}`}>
      {pinMode && (
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 300, damping: 25 }}
          className="absolute top-3 left-1/2 -translate-x-1/2 z-20 glass-panel px-4 py-2 rounded-lg text-center text-[12px] font-medium shadow-xl"
        >
          Click anywhere on the map to place:{' '}
          <span className="font-mono-tabular underline ml-1">
            {pinMode === 'origin'
              ? 'Origin'
              : pinMode === 'destination'
              ? 'Destination'
              : 'Disruption Location'}
          </span>
        </motion.div>
      )}

      <MapContainer
        center={[cityCenter.lat, cityCenter.lon]}
        zoom={cityCenter.zoom || 12}
        className="w-full h-full z-0"
        zoomControl={false}
        attributionControl={true}
      >
        <TileLayer
          ref={tileLayerRef}
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          maxZoom={19}
          crossOrigin=""
        />

        <MapViewportController
          center={cityCenter}
          zoom={cityCenter.zoom || 12}
          focusPoint={focusPoint}
        />
        <MapClickHandler pinMode={pinMode} onMapClick={onMapClick} />

        {/* Alternative / Compromised Routes */}
        {routes
          .filter((r) => r.id !== recommendedRouteId)
          .map((route) => (
            <RoutePolyline
              key={route.id}
              route={route}
              isRecommended={false}
              isCompromised={route.isCompromised}
              isDetour={route.isDetour}
            />
          ))}

        {/* AI Recommended Safe Route */}
        {routes
          .filter((r) => r.id === recommendedRouteId)
          .map((route) => (
            <RoutePolyline
              key={route.id}
              route={route}
              isRecommended={true}
              isCompromised={route.isCompromised}
              isDetour={route.isDetour}
            />
          ))}

        {/* Priority Police Dispatch Route */}
        {dispatchRoute && <DispatchRoutePolyline route={dispatchRoute} />}

        {/* Shaded Hazard Radius Circles & Markers */}
        {activeDisruptions.map((hazard) => (
          <div key={hazard.id}>
            <HazardCircle hazard={hazard} />
            <HazardMarker hazard={hazard} />
          </div>
        ))}

        {/* Pending Hazard Pin Preview */}
        {pendingHazardPin && <PendingHazardMarker pendingHazardPin={pendingHazardPin} />}

        {/* Origin & Destination Pins */}
        {origin && <OriginMarker origin={origin} />}
        {destination && <DestinationMarker destination={destination} />}
      </MapContainer>
    </div>
  );
}