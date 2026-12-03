import { useEffect, useState, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  AlertCircle,
  ArrowUpDown,
  CheckCircle2,
  CloudRain,
  Crosshair,
  Loader2,
  MapPin,
  Route as RouteIcon,
  ShieldCheck,
} from 'lucide-react';
import { searchIndianPlaces } from '../services/geoRoutingApi';
import { DISRUPTION_CATEGORIES } from '../engine/routeRiskEngine';

function formatDuration(seconds) {
  const mins = Math.max(1, Math.round(seconds / 60));
  if (mins < 60) return `${mins} min`;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return `${hrs}h ${rem}m`;
}

function getRiskBadgeStyle(level) {
  if (level === 'Critical') {
    return 'bg-[#EF4444]/20 text-[#FCA5A5] border-[#EF4444]/40';
  }
  if (level === 'Moderate') {
    return 'bg-[#F59E0B]/20 text-[#FCD34D] border-[#F59E0B]/40';
  }
  return 'bg-[#10B981]/20 text-[#6EE7B7] border-[#10B981]/40';
}

const RouteCard = motion(({ route, isRecommended, isSelected, isDirect, directRoute, onClick, index, intersectingHazards, avoidedHazards, trafficFeed, weather, activeRoute, onSelectRoute, formatDuration, getRiskBadgeStyle }) => (
  <motion.button
    key={route.id}
    type="button"
    onClick={() => onSelectRoute(route.id)}
    initial={{ opacity: 0, y: 8 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ delay: index * 0.05, duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
    whileHover={{ y: -1, boxShadow: 'inset 0 1px 0 0 rgba(255, 255, 255, 0.14), 0 8px 24px -6px rgba(0, 0, 0, 0.5)' }}
    whileTap={{ scale: 0.98 }}
    className={`w-full text-left p-3 rounded-xl transition-all cursor-pointer relative overflow-hidden ${
      isSelected
        ? 'route-card-selected'
        : 'glass-card hover:glass-card-elevated'
    }`}
  >
    <motion.div
      initial={{ scaleX: 0 }}
      animate={{ scaleX: 1 }}
      transition={{ delay: index * 0.05 + 0.1, duration: 0.3, ease: 'easeOut' }}
      className="absolute left-0 top-0 bottom-0 w-1"
      style={{ background: isRecommended ? 'linear-gradient(180deg, #10B981, #0EA5E9)' : 'linear-gradient(180deg, #64748B, #475569)' }}
    />
    <div className="flex items-center justify-between gap-2 relative z-10">
      <div className="flex items-center gap-1.5 min-w-0">
        {isRecommended ? (
          <motion.div
            animate={{ rotate: [0, 0, 5, -5, 0] }}
            transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
            className="text-[#10B981]"
          >
            <ShieldCheck className="w-4 h-4 shrink-0" />
          </motion.div>
        ) : (
          <MapPin className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
        )}
        <span className="text-[12.5px] font-semibold text-[#F8FAFC] truncate">
          {isRecommended
            ? route.isDetour
              ? 'AI Detour Safe Route'
              : 'AI Recommended Safe Route'
            : isDirect
            ? 'Direct Route'
            : 'Alternative Route'}
        </span>
      </div>
      <span
        className={`text-[11px] font-mono-tabular font-semibold px-2 py-1 rounded-lg border shrink-0 ${getRiskBadgeStyle(route.riskLevel)}`}
      >
        Risk {route.riskScore}/100
      </span>
    </div>

    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.05 + 0.15, duration: 0.2 }}
      className="mt-2 grid grid-cols-3 gap-2 text-[12px]"
    >
      <div className="glass-card p-2 rounded-lg">
        <div className="text-[10px] text-[#64748B]">Adj. ETA</div>
        <div className="font-mono-tabular font-semibold text-[#F8FAFC] mt-0.5">
          {formatDuration(route.adjustedDurationSec)}
        </div>
      </div>
      <div className="glass-card p-2 rounded-lg">
        <div className="text-[10px] text-[#64748B]">Distance</div>
        <div className="font-mono-tabular font-semibold text-[#F8FAFC] mt-0.5">
          {(route.distanceMeters / 1000).toFixed(1)} km
        </div>
      </div>
      <div className="glass-card p-2 rounded-lg">
        <div className="text-[10px] text-[#64748B]">Penalty</div>
        <div
          className={`font-mono-tabular font-semibold mt-0.5 ${
            Math.round(route.delaySec / 60) >= 5 ? 'text-[#FCA5A5]' : 'text-[#94A3B8]'
          }`}
        >
          +{Math.round(route.delaySec / 60)} min
        </div>
      </div>
    </motion.div>

    {(intersectingHazards.length > 0 || avoidedHazards.length > 0) && (
      <AnimatePresence>
        {intersectingHazards.length > 0 ? (
          <motion.div
            key="hazards"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="mt-2 pt-2 border-t border-white/10 space-y-1"
          >
            {intersectingHazards.map((h, i) => {
              const cat = DISRUPTION_CATEGORIES[h.category] || DISRUPTION_CATEGORIES.accident;
              return (
                <motion.div
                  key={h.id}
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: i * 0.03 }}
                  className="text-[11px] flex items-center justify-between gap-2 text-[#FCA5A5]"
                >
                  <span className="truncate flex items-center gap-1.5">
                    <motion.span
                      animate={{ scale: [1, 1.1, 1] }}
                      transition={{ duration: 1.5, repeat: Infinity }}
                      className="w-1.5 h-1.5 rounded-full"
                      style={{ backgroundColor: cat.color }}
                    />
                    Intersects: {h.title} ({cat.label})
                  </span>
                  <span className="font-mono-tabular shrink-0">{h.closestMeters}m</span>
                </motion.div>
              );
            })}
          </motion.div>
        ) : (
          <motion.div
            key="avoided"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            className="mt-2 pt-2 border-t border-white/10 text-[11px] text-[#6EE7B7] flex items-center gap-1"
          >
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            <span>
              Avoids {avoidedHazards.length} active city disruption{avoidedHazards.length > 1 ? 's' : ''}
            </span>
          </motion.div>
        )}
      </AnimatePresence>
    )}
  </motion.button>
));

function PlaceInput({
  label,
  value,
  onSelectPlace,
  pinActive,
  onTogglePin,
  dotColor,
}) {
  const [text, setText] = useState(value?.label || '');
  const [results, setResults] = useState([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const inputRef = useRef(null);

  useEffect(() => {
    setText(value?.label || '');
  }, [value?.label]);

  useEffect(() => {
    const trimmed = text.trim();
    if (!open || trimmed.length < 2 || trimmed === value?.label) {
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await searchIndianPlaces(trimmed, controller.signal);
        setResults(res);
      } catch {
        // ignore abort
      } finally {
        setLoading(false);
      }
    }, 320);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [text, open, value?.label]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (inputRef.current && !inputRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <motion.div
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      ref={inputRef}
      className="relative"
    >
      <div className="flex items-center justify-between mb-1">
        <span className="text-[11px] font-medium uppercase tracking-wider text-[#94A3B8]">
          {label}
        </span>
      </div>
      <div className="flex items-center gap-1.5">
        <div className="relative flex-1">
          <span
            className="w-2 h-2 rounded-full absolute left-2.5 top-1/2 -translate-y-1/2"
            style={{ backgroundColor: dotColor }}
          />
          <input
            type="text"
            value={text}
            onFocus={() => setOpen(true)}
            onChange={(e) => {
              setText(e.target.value);
              setOpen(true);
            }}
            placeholder={`Search ${label.toLowerCase()} in India...`}
            className="w-full h-10 pl-9 pr-10 text-[13px] glass-input rounded-lg placeholder:text-[#64748B]"
          />
        </div>
        <motion.button
          type="button"
          onClick={onTogglePin}
          title={`Pin ${label} on map`}
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          className={`h-10 w-10 rounded-lg border flex items-center justify-center shrink-0 transition-all cursor-pointer ${
            pinActive
              ? 'bg-[#0EA5E9] text-[#FFFFFF] border-[#0EA5E9] shadow-[0_0_0_2px_rgba(14,165,233,0.3)]'
              : 'glass-card text-[#94A3B8] hover:text-[#F8FAFC] hover:border-white/20'
          }`}
        >
          <Crosshair className="w-4 h-4" />
        </motion.button>
      </div>

      {open && (loading || results.length > 0) && (
        <AnimatePresence>
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.15 }}
            className="absolute left-0 right-12 top-[54px] glass-panel rounded-xl shadow-xl z-40 max-h-56 overflow-y-auto border border-white/10"
          >
            {loading ? (
              <div className="px-3 py-2 text-[12px] text-[#94A3B8]">Searching India...</div>
            ) : (
              results.map((item, i) => (
                <motion.button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelectPlace({ label: item.label, lat: item.lat, lon: item.lon });
                    setOpen(false);
                    setResults([]);
                  }}
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: i * 0.02 }}
                  whileHover={{ backgroundColor: 'rgba(255,255,255,0.08)' }}
                  whileTap={{ scale: 0.99 }}
                  className="w-full text-left px-3 py-2.5 text-[12px] border-b last:border-b-0 border-white/10 cursor-pointer"
                >
                  <div className="font-medium text-[#F8FAFC] truncate">{item.label}</div>
                  <div className="text-[10px] font-mono-tabular text-[#64748B] mt-0.5">
                    {item.lat.toFixed(4)}, {item.lon.toFixed(4)}
                  </div>
                </motion.button>
              ))
            )}
          </motion.div>
        </AnimatePresence>
      )}
    </motion.div>
  );
}

export default function DriverSidebar({
  origin,
  destination,
  onSetOrigin,
  onSetDestination,
  onSwapEndpoints,
  pinMode,
  onTogglePinMode,
  routeAnalysis,
  routingLoading,
  routingError,
  selectedRouteId,
  onSelectRoute,
  weather,
  trafficFeed,
}) {
  const { recommended, direct, all } = routeAnalysis;
  const activeRoute = all.find((r) => r.id === selectedRouteId) || recommended;

  return (
    <aside className="w-full sm:w-[400px] h-full glass-panel border-r border-white/10 flex flex-col shrink-0 z-20 overflow-hidden">
      {/* Route Planner Header */}
      <div className="p-4 border-b border-white/10 space-y-3">
        <div className="flex items-center justify-between">
          <motion.h2
            initial={{ opacity: 0, x: -8 }}
            animate={{ opacity: 1, x: 0 }}
            className="text-[13px] font-semibold text-[#F8FAFC] flex items-center gap-1.5"
          >
            <RouteIcon className="w-4 h-4 text-[#64748B]" />
            <span>Dynamic Safe Routing</span>
          </motion.h2>
          <motion.button
            type="button"
            onClick={onSwapEndpoints}
            whileHover={{ scale: 1.03, rotate: 180 }}
            whileTap={{ scale: 0.97 }}
            className="h-10 px-3 rounded-lg border border-white/10 glass-card hover:glass-card-elevated text-[11.5px] font-medium text-[#F8FAFC] flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowUpDown className="w-3.5 h-3.5" />
            <span>Swap</span>
          </motion.button>
        </div>

        <PlaceInput
          label="Origin"
          value={origin}
          onSelectPlace={onSetOrigin}
          pinActive={pinMode === 'origin'}
          onTogglePin={() => onTogglePinMode(pinMode === 'origin' ? null : 'origin')}
          dotColor="#0EA5E9"
        />

        <PlaceInput
          label="Destination"
          value={destination}
          onSelectPlace={onSetDestination}
          pinActive={pinMode === 'destination'}
          onTogglePin={() => onTogglePinMode(pinMode === 'destination' ? null : 'destination')}
          dotColor="#10B981"
        />
      </div>

      {/* Scrollable Route Comparison & Telemetry */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        <AnimatePresence mode="wait">
          {routingLoading && (
            <motion.div
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              className="p-3 rounded-xl glass-card border border-white/10 flex items-center gap-2 text-[12.5px] text-[#94A3B8]"
            >
              <Loader2 className="w-4 h-4 animate-spin text-[#38BDF8]" />
              <span>Computing OSRM routes & hazard intersections...</span>
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence mode="wait">
          {routingError && (
            <motion.div
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              className="p-3 rounded-xl glass-card border border-[#EF4444]/30 bg-[#EF4444]/10 text-[12px] text-[#FCA5A5] flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{routingError}</span>
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence mode="wait">
          {!routingLoading && all.length === 0 && !routingError && (
            <motion.div
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              className="p-4 rounded-xl glass-card border border-white/10 text-[12.5px] text-[#94A3B8] text-center"
            >
              Select Origin and Destination or use the crosshair pin tool to compute live routes.
            </motion.div>
          )}
        </AnimatePresence>

        {/* Route Comparison Cards */}
        {all.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
            className="space-y-2"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                Evaluated Routes ({all.length})
              </span>
              {recommended && direct && recommended.id !== direct.id && (
                <motion.span
                  animate={{ scale: [1, 1.02, 1] }}
                  transition={{ duration: 2, repeat: Infinity }}
                  className="text-[11px] font-mono-tabular text-[#10B981] font-medium"
                >
                  Risk -{direct.riskScore - recommended.riskScore} pts
                </motion.span>
              )}
            </div>

            {all.map((route, index) => {
              const isRecommended = recommended && route.id === recommended.id;
              const isSelected = activeRoute && route.id === activeRoute.id;
              const isDirect = direct && route.id === direct.id;

              return (
                <RouteCard
                  key={route.id}
                  route={route}
                  isRecommended={isRecommended}
                  isSelected={isSelected}
                  isDirect={isDirect}
                  directRoute={direct}
                  onSelectRoute={onSelectRoute}
                  index={index}
                  intersectingHazards={route.intersectingHazards}
                  avoidedHazards={route.avoidedHazards}
                  trafficFeed={trafficFeed}
                  weather={weather}
                  activeRoute={activeRoute}
                  formatDuration={formatDuration}
                  getRiskBadgeStyle={getRiskBadgeStyle}
                />
              );
            })}
          </motion.div>
        )}

        {/* Parameter Breakdown for Selected Route */}
        {activeRoute && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1, duration: 0.3 }}
            className="p-3 rounded-xl glass-card border border-white/10 space-y-2"
          >
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
              Risk Fusion Breakdown
            </div>
            <div className="grid grid-cols-3 gap-2">
              <motion.div
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.15, duration: 0.2 }}
                className="p-2 rounded-lg glass-card border border-white/10"
              >
                <div className="text-[10px] text-[#64748B]">Camera AI</div>
                <div className="text-[12.5px] font-mono-tabular font-semibold text-[#F8FAFC] mt-0.5">
                  +{activeRoute.breakdown.trafficRisk}
                </div>
                <div className="text-[10px] text-[#64748B] mt-0.5">
                  {trafficFeed?.density || 'Low'}
                </div>
              </motion.div>
              <motion.div
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.18, duration: 0.2 }}
                className="p-2 rounded-lg glass-card border border-white/10"
              >
                <div className="text-[10px] text-[#64748B]">Weather</div>
                <div className="text-[12.5px] font-mono-tabular font-semibold text-[#F8FAFC] mt-0.5">
                  +{activeRoute.breakdown.weatherRisk}
                </div>
                <div className="text-[10px] text-[#64748B] mt-0.5">
                  {weather ? `${weather.rainMm}mm` : 'N/A'}
                </div>
              </motion.div>
              <motion.div
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.21, duration: 0.2 }}
                className="p-2 rounded-lg glass-card border border-white/10"
              >
                <div className="text-[10px] text-[#64748B]">Disruptions</div>
                <div className="text-[12.5px] font-mono-tabular font-semibold text-[#F8FAFC] mt-0.5">
                  +{activeRoute.breakdown.hazardRisk}
                </div>
                <div className="text-[10px] text-[#64748B] mt-0.5">
                  {activeRoute.intersectingHazards.length} hit
                </div>
              </motion.div>
            </div>
          </motion.div>
        )}

        {/* 6-Hour Weather Strip */}
        {weather && weather.forecast6h?.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1, duration: 0.3 }}
            className="p-3 rounded-xl glass-card border border-white/10 space-y-2"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] flex items-center gap-1.5">
                <CloudRain className="w-3.5 h-3.5 text-[#38BDF8]" />
                <span>6-Hour Visibility & Rain</span>
              </span>
              <span className="text-[11px] text-[#64748B]">{weather.conditionLabel}</span>
            </div>
            <div className="grid grid-cols-6 gap-1.5">
              {weather.forecast6h.map((slot, i) => (
                <motion.div
                  key={slot.timeLabel}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.15 + i * 0.02, duration: 0.2 }}
                  className="py-2 px-1.5 rounded-lg glass-card border border-white/10 text-center"
                >
                  <div className="text-[10px] font-mono-tabular text-[#64748B]">
                    {slot.timeLabel}
                  </div>
                  <div className="text-[11.5px] font-mono-tabular font-semibold text-[#F8FAFC] mt-0.5">
                    {slot.visibilityKm}km
                  </div>
                  <div className="text-[10px] font-mono-tabular text-[#64748B]">
                    {slot.precipProb}%
                  </div>
                </motion.div>
              ))}
            </div>
          </motion.div>
        )}
      </div>
    </aside>
  );
}