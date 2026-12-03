import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  CloudRain,
  Eye,
  MapPin,
  Navigation,
  PanelLeft,
  Search,
  ShieldAlert,
  Thermometer,
  Wind,
  ChevronDown,
} from 'lucide-react';
import { INDIAN_CITY_PRESETS } from '../data/cities';
import { searchIndianPlaces } from '../services/geoRoutingApi';

export default function TopBar({
  activeCity,
  onSelectCity,
  weather,
  weatherLoading,
  roleMode,
  onRoleChange,
  sidebarOpen,
  onToggleSidebar,
}) {
  const [cityQuery, setCityQuery] = useState('');
  const [cityResults, setCityResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [showSearchDropdown, setShowSearchDropdown] = useState(false);
  const [showForecast, setShowForecast] = useState(false);
  const searchRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (searchRef.current && !searchRef.current.contains(e.target)) {
        setShowSearchDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    const trimmed = cityQuery.trim();
    if (trimmed.length < 2) {
      setCityResults([]);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const results = await searchIndianPlaces(trimmed, controller.signal);
        setCityResults(results);
        setShowSearchDropdown(true);
      } catch {
        // ignore abort
      } finally {
        setSearching(false);
      }
    }, 320);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [cityQuery]);

  const handlePickPreset = (e) => {
    const preset = INDIAN_CITY_PRESETS.find((c) => c.id === e.target.value);
    if (preset) {
      onSelectCity(preset);
      setCityQuery('');
      setShowSearchDropdown(false);
    }
  };

  const handlePickSearchCity = (place) => {
    onSelectCity({
      id: `custom-${place.id}`,
      name: place.label.split(',')[0],
      state: 'India',
      lat: place.lat,
      lon: place.lon,
      zoom: 12,
      defaultOrigin: null,
      defaultDest: null,
      sampleDisruptions: [],
    });
    setCityQuery('');
    setShowSearchDropdown(false);
  };

  return (
    <motion.header
      initial={{ y: -20, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
      className="h-[56px] w-full glass-panel border-b border-white/10 px-3 flex items-center justify-between gap-3 z-30 shrink-0"
    >
      {/* Left: Drawer Toggle + Brand + City Switcher */}
      <div className="flex items-center gap-2.5 min-w-0">
        <motion.button
          type="button"
          onClick={onToggleSidebar}
          title={sidebarOpen ? 'Collapse Panel' : 'Expand Panel'}
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          className="h-9 w-9 rounded-lg border border-white/10 glass-card hover:glass-card-elevated text-[#F8FAFC] flex items-center justify-center cursor-pointer shrink-0"
        >
          <motion.div
            animate={{ rotate: sidebarOpen ? 180 : 0 }}
            transition={{ type: 'spring', stiffness: 300, damping: 25 }}
          >
            <PanelLeft className="w-4.5 h-4.5" />
          </motion.div>
        </motion.button>

        <motion.div
          initial={{ opacity: 0, x: -8 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: 0.05 }}
          className="flex items-center gap-2 pr-2 border-r border-white/10 shrink-0"
        >
          <div className="w-2.5 h-2.5 rounded-sm bg-[#38BDF8]" />
          <span className="text-[14px] font-semibold tracking-tight text-[#F8FAFC]">
            TrafficSense AI
          </span>
          <span className="hidden xl:inline-block text-[10px] font-mono-tabular uppercase px-2 py-0.5 rounded-lg glass-card border border-white/10 text-[#94A3B8]">
            IND-OPS
          </span>
        </motion.div>

        {/* Quick Preset Selector */}
        <motion.div
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="flex items-center gap-1.5 shrink-0"
        >
          <MapPin className="w-3.5 h-3.5 text-[#64748B] hidden sm:block" />
          <motion.select
            aria-label="Indian City Presets"
            value={INDIAN_CITY_PRESETS.some((c) => c.id === activeCity.id) ? activeCity.id : ''}
            onChange={handlePickPreset}
            className="h-9 text-[12.5px] font-medium glass-input rounded-lg px-3 text-[#F8FAFC] cursor-pointer"
            whileFocus={{ borderColor: 'rgba(56, 189, 248, 0.7)' }}
          >
            <option value="" disabled>
              {activeCity.name} (Custom)
            </option>
            {INDIAN_CITY_PRESETS.map((city) => (
              <option key={city.id} value={city.id}>
                {city.name}
              </option>
            ))}
          </motion.select>
        </motion.div>

        {/* Live Nominatim Any-City Search */}
        <motion.div
          ref={searchRef}
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15 }}
          className="relative hidden md:block w-56 lg:w-64"
        >
          <div className="relative flex items-center">
            <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 pointer-events-none" />
            <motion.input
              type="text"
              value={cityQuery}
              onChange={(e) => setCityQuery(e.target.value)}
              onFocus={() => cityResults.length > 0 && setShowSearchDropdown(true)}
              placeholder="Search any Indian city..."
              className="w-full h-9 pl-9 pr-9 text-[12.5px] glass-input rounded-lg placeholder:text-[#64748B]"
              whileFocus={{ borderColor: 'rgba(56, 189, 248, 0.7)' }}
            />
          </div>

          <AnimatePresence>
            {showSearchDropdown && (
              <motion.div
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.15 }}
                className="absolute left-0 right-0 top-[42px] glass-panel border border-white/10 rounded-xl shadow-2xl z-50 overflow-hidden dropdown-glass"
              >
                {searching ? (
                  <div className="px-3 py-2 text-[12px] text-[#94A3B8]">Searching India...</div>
                ) : cityResults.length === 0 ? (
                  <div className="px-3 py-2 text-[12px] text-[#94A3B8]">No matching places</div>
                ) : (
                  cityResults.map((place, i) => (
                    <motion.button
                      key={place.id}
                      type="button"
                      onClick={() => handlePickSearchCity(place)}
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: i * 0.02 }}
                      whileHover={{ backgroundColor: 'rgba(255,255,255,0.08)' }}
                      whileTap={{ scale: 0.99 }}
                      className="w-full text-left px-3 py-2 text-[12px] border-b last:border-b-0 border-white/10 flex flex-col cursor-pointer"
                    >
                      <span className="font-medium text-[#F8FAFC] truncate">{place.label}</span>
                      <span className="text-[10px] font-mono-tabular text-[#64748B]">
                        {place.lat.toFixed(4)}, {place.lon.toFixed(4)}
                      </span>
                    </motion.button>
                  ))
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      </div>

      {/* Right: Open-Meteo Telemetry Pill + Role Switch */}
      <div className="flex items-center gap-2.5 shrink-0">
        {/* Live Weather Pill */}
        <motion.div
          initial={{ opacity: 0, x: 8 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: 0.2 }}
          className="relative"
        >
          <motion.button
            type="button"
            onClick={() => setShowForecast((prev) => !prev)}
            whileHover={{ scale: 1.01 }}
            whileTap={{ scale: 0.99 }}
            className="h-9 px-3 rounded-lg border border-white/10 glass-card hover:glass-card-elevated flex items-center gap-2 text-[12px] cursor-pointer"
            title="Live Open-Meteo Telemetry (Click for 6h Forecast)"
          >
            {weatherLoading && !weather ? (
              <span className="text-[#94A3B8]">Loading weather...</span>
            ) : weather ? (
              <>
                <span className="flex items-center gap-1 font-mono-tabular text-[#F8FAFC]">
                  <Thermometer className="w-3.5 h-3.5 text-[#38BDF8]" />
                  {weather.temperatureC}\u00b0C
                </span>
                <span
                  className={`hidden sm:flex items-center gap-1 font-mono-tabular ${
                    weather.rainMm >= 1.5 ? 'text-[#FCD34D] font-medium' : 'text-[#94A3B8]'
                  }`}
                >
                  <CloudRain className="w-3.5 h-3.5" />
                  {weather.rainMm}mm
                </span>
                <span
                  className={`hidden lg:flex items-center gap-1 font-mono-tabular ${
                    weather.visibilityKm <= 3 ? 'text-[#FCD34D] font-medium' : 'text-[#94A3B8]'
                  }`}
                >
                  <Eye className="w-3.5 h-3.5" />
                  {weather.visibilityKm}km
                </span>
                <span className="hidden xl:flex items-center gap-1 font-mono-tabular text-[#94A3B8]">
                  <Wind className="w-3.5 h-3.5" />
                  {weather.windSpeedKmh}km/h
                </span>
                <motion.div
                  animate={{ rotate: showForecast ? 180 : 0 }}
                  transition={{ duration: 0.2 }}
                  className="text-[#64748B]"
                >
                  <ChevronDown className="w-3.5 h-3.5" />
                </motion.div>
              </>
            ) : (
              <span className="text-[#94A3B8]">Weather unavailable</span>
            )}
          </motion.button>

          <AnimatePresence>
            {showForecast && weather && (
              <motion.div
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.15 }}
                className="absolute right-0 top-[44px] w-72 glass-panel border border-white/10 rounded-xl shadow-2xl p-3 z-50 dropdown-glass"
              >
                <div className="flex items-center justify-between pb-2 mb-2 border-b border-white/10">
                  <span className="text-[12px] font-semibold text-[#F8FAFC]">
                    {activeCity.name} \u00b7 6h Forecast
                  </span>
                  <span className="text-[11px] text-[#94A3B8]">{weather.conditionLabel}</span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {weather.forecast6h.map((slot, i) => (
                    <motion.div
                      key={slot.timeLabel}
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: i * 0.02 }}
                      className="p-2 rounded-lg glass-card border border-white/10 text-center"
                    >
                      <div className="text-[10px] font-mono-tabular text-[#94A3B8]">
                        {slot.timeLabel}
                      </div>
                      <div className="text-[11.5px] font-mono-tabular font-semibold text-[#F8FAFC] mt-0.5">
                        {slot.visibilityKm}km vis
                      </div>
                      <div className="text-[10px] font-mono-tabular text-[#94A3B8]">
                        {slot.precipProb}% rain
                      </div>
                    </motion.div>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>

        {/* Dual-Role Switch */}
        <motion.div
          initial={{ opacity: 0, x: 8 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: 0.25 }}
          className="flex items-center glass-card border border-white/10 p-0.5 rounded-lg"
        >
          <motion.button
            type="button"
            onClick={() => onRoleChange('driver')}
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            className={`h-8 px-3 rounded-md text-[12px] font-medium flex items-center gap-1.5 cursor-pointer transition-all ${
              roleMode === 'driver'
                ? 'glass-panel border border-white/20 text-[#F8FAFC] shadow-lg'
                : 'text-[#94A3B8] hover:text-[#F8FAFC]'
            }`}
          >
            <Navigation className="w-3.5 h-3.5" />
            <span>Driver</span>
          </motion.button>
          <motion.button
            type="button"
            onClick={() => onRoleChange('control')}
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            className={`h-8 px-3 rounded-md text-[12px] font-medium flex items-center gap-1.5 cursor-pointer transition-all ${
              roleMode === 'control'
                ? 'glass-panel border border-white/20 text-[#F8FAFC] shadow-lg'
                : 'text-[#94A3B8] hover:text-[#F8FAFC]'
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>Control Room</span>
          </motion.button>
        </motion.div>
      </div>
    </motion.header>
  );
}