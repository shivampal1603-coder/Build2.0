import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Camera,
  CheckCircle2,
  Crosshair,
  Plus,
  Radio,
  Shield,
  Siren,
  Trash2,
  Upload,
  X,
  ChevronDown,
  Video,
  Zap,
  AlertTriangle,
} from 'lucide-react';
import { DISRUPTION_CATEGORIES } from '../engine/routeRiskEngine';
import LiveCameraFeed from './LiveCameraFeed';

export default function ControlRoomSidebar({
  activeCity,
  trafficFeed,
  onUpdateTrafficFeed,
  onTriggerCameraAlert,
  disruptions,
  onAddDisruption,
  onToggleDisruption,
  onDeleteDisruption,
  onDispatchPriorityUnit,
  dispatchInfo,
  pinMode,
  onTogglePinMode,
  pendingHazardPin,
  cameraLocation,
  onCameraLocationChange,
  autoRerouteEnabled,
  onAutoRerouteToggle,
  onWebcamAlert,
}) {
  const [showModelConfig, setShowModelConfig] = useState(false);
  const [endpointUrl, setEndpointUrl] = useState('');
  const [manualTitle, setManualTitle] = useState('');
  const [manualCategory, setManualCategory] = useState('accident');
  const [manualSeverity, setManualSeverity] = useState('Critical');
  const [manualRadius, setManualRadius] = useState(650);
  const [manualActiveWindow, setManualActiveWindow] = useState('Now - 22:00 IST');

  const densityBadge =
    trafficFeed?.density === 'Heavy'
      ? 'bg-[#EF4444]/20 text-[#FCA5A5] border-[#EF4444]/40'
      : trafficFeed?.density === 'Moderate'
      ? 'bg-[#F59E0B]/20 text-[#FCD34D] border-[#F59E0B]/40'
      : 'bg-[#10B981]/20 text-[#6EE7B7] border-[#10B981]/40';

  const handleManualDisruption = (e) => {
    e.preventDefault();
    if (!manualTitle.trim()) return;
    const targetLat = cameraLocation?.lat ?? activeCity.lat;
    const targetLon = cameraLocation?.lon ?? activeCity.lon;
    onAddDisruption({
      id: `ops-${Date.now()}`,
      title: manualTitle.trim(),
      category: manualCategory,
      severity: manualSeverity,
      lat: targetLat,
      lon: targetLon,
      radiusMeters: Number(manualRadius),
      activeWindow: manualActiveWindow.trim() || 'Active Now',
      active: true,
      source: 'Control Room Manual Entry',
    });
    setManualTitle('');
    onTogglePinMode(null);
  };

  return (
    <aside className="w-full sm:w-[400px] h-full glass-panel border-r border-white/10 flex flex-col shrink-0 z-20 overflow-hidden">
      <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Shield className="w-4 h-4 text-[#38BDF8]" />
          <motion.h2
            initial={{ opacity: 0, x: -8 }}
            animate={{ opacity: 1, x: 0 }}
            className="text-[13px] font-semibold text-[#F8FAFC]"
          >
            Police & Control Room
          </motion.h2>
        </div>
        <span className="text-[10.5px] font-mono-tabular px-2 py-1 rounded-lg glass-card border border-white/10 text-[#94A3B8]">
          {activeCity.name}
        </span>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        {/* 1. Live Camera Feed & AI Detection */}
        <motion.section
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          className="space-y-3"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] flex items-center gap-1.5">
              <Video className="w-3.5 h-3.5 text-[#38BDF8]" />
              <span>Live Camera AI Feed</span>
            </span>
            <motion.button
              type="button"
              onClick={() => setShowModelConfig((p) => !p)}
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              className="text-[11px] text-[#64748B] hover:text-[#38BDF8] underline underline-offset-2 cursor-pointer flex items-center gap-1"
            >
              Model Hook
              <motion.div
                animate={{ rotate: showModelConfig ? 180 : 0 }}
                transition={{ duration: 0.2 }}
              >
                <ChevronDown className="w-3.5 h-3.5" />
              </motion.div>
            </motion.button>
          </div>

          <AnimatePresence>
            {showModelConfig && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="p-2.5 rounded-xl glass-card border border-white/10 space-y-1.5 text-[11px]"
              >
                <div className="text-[#64748B]">
                  Auto-checks <code className="font-mono-tabular">/models/traffic_detector.onnx</code>{' '}
                  via <code className="font-mono-tabular">onnxruntime-web</code>, or optional REST URL:
                </div>
                <input
                  type="url"
                  value={endpointUrl}
                  onChange={(e) => setEndpointUrl(e.target.value)}
                  placeholder="Optional REST inference URL (e.g. http://localhost:8000/detect)"
                  className="w-full h-10 px-3 rounded-lg glass-input text-[11.5px]"
                />
              </motion.div>
            )}
          </AnimatePresence>

          <LiveCameraFeed
            activeCity={activeCity}
            cameraLocation={cameraLocation}
            onCameraLocationChange={onCameraLocationChange}
            onWebcamAlert={onWebcamAlert}
            autoRerouteEnabled={autoRerouteEnabled}
            onAutoRerouteToggle={onAutoRerouteToggle}
            inferenceLatency={0}
          />
        </motion.section>

        {/* 2. Manual Disruption & Event Dispatcher */}
        <motion.section
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.05, duration: 0.3 }}
          className="pt-4 border-t border-white/10 space-y-3"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
              Disruption & Event Dispatcher
            </span>
            <motion.button
              type="button"
              onClick={() => onTogglePinMode(pinMode === 'hazard' ? null : 'hazard')}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              className={`h-10 px-3 rounded-lg border text-[11px] font-medium flex items-center gap-1.5 cursor-pointer transition-all ${
                pinMode === 'hazard'
                  ? 'bg-[#0EA5E9] text-[#FFFFFF] border-[#0EA5E9] shadow-[0_0_0_2px_rgba(14,165,233,0.3)]'
                  : 'glass-card hover:glass-card-elevated text-[#F8FAFC] border-white/10'
              }`}
            >
              <Crosshair className="w-3.5 h-3.5" />
              <span>{pinMode === 'hazard' ? 'Click Map...' : 'Pin on Map'}</span>
            </motion.button>
          </div>

          <form onSubmit={handleManualDisruption} className="space-y-3">
            <motion.div
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.05 }}
            >
              <input
                type="text"
                value={manualTitle}
                onChange={(e) => setManualTitle(e.target.value)}
                placeholder="Incident / event title (e.g. Arterial Waterlogging)"
                required
                className="w-full h-10 px-3 text-[12.5px] glass-input rounded-lg"
              />
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.08 }}
              className="grid grid-cols-2 gap-2"
            >
              <motion.select
                value={manualCategory}
                onChange={(e) => setManualCategory(e.target.value)}
                className="h-10 text-[12px] glass-input rounded-lg px-3"
              >
                {Object.values(DISRUPTION_CATEGORIES).map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.label}
                  </option>
                ))}
              </motion.select>

              <motion.select
                value={manualSeverity}
                onChange={(e) => setManualSeverity(e.target.value)}
                className="h-10 text-[12px] glass-input rounded-lg px-3"
              >
                <option value="Low">Low Severity</option>
                <option value="Moderate">Moderate Severity</option>
                <option value="Critical">Critical Severity</option>
              </motion.select>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.11 }}
              className="space-y-1.5"
            >
              <div className="flex items-center justify-between text-[11px] text-[#94A3B8]">
                <span>Impact Radius</span>
                <span className="font-mono-tabular font-semibold text-[#F8FAFC]">
                  {manualRadius} m
                </span>
              </div>
              <input
                type="range"
                min={200}
                max={3000}
                step={50}
                value={manualRadius}
                onChange={(e) => setManualRadius(Number(e.target.value))}
                className="w-full accent-[#38BDF8] cursor-pointer h-2"
              />
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.14 }}
              className="grid grid-cols-2 gap-2 items-center"
            >
              <motion.input
                type="text"
                value={manualActiveWindow}
                onChange={(e) => setManualActiveWindow(e.target.value)}
                placeholder="Active window"
                className="h-10 px-3 text-[11.5px] glass-input rounded-lg"
                whileFocus={{ borderColor: 'rgba(56, 189, 248, 0.7)' }}
              />
              <div className="text-[10.5px] font-mono-tabular text-[#64748B] truncate text-right">
                {cameraLocation
                  ? `${cameraLocation.lat.toFixed(4)}, ${cameraLocation.lon.toFixed(4)}`
                  : `Center: ${activeCity.lat.toFixed(3)}, ${activeCity.lon.toFixed(3)}`}
              </div>
            </motion.div>

            <motion.button
              type="submit"
              disabled={!manualTitle.trim()}
              whileHover={{ scale: 1.01, boxShadow: '0 8px 24px -8px rgba(14, 165, 233, 0.5)' }}
              whileTap={{ scale: 0.98 }}
              className="w-full h-10 rounded-lg bg-[#0EA5E9] hover:bg-[#0284C7] text-[#FFFFFF] text-[12px] font-medium flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Log Manual Disruption</span>
            </motion.button>
          </form>
        </motion.section>

        {/* 3. Active Incidents & Priority Dispatch */}
        <motion.section
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1, duration: 0.3 }}
          className="pt-4 border-t border-white/10 space-y-3"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
              Active Incidents ({disruptions.filter((d) => d.active !== false).length})
            </span>
            {dispatchInfo && (
              <motion.span
                animate={{ scale: [1, 1.02, 1] }}
                transition={{ duration: 2, repeat: Infinity }}
                className="text-[11px] font-mono-tabular font-semibold text-[#38BDF8]"
              >
                Unit ETA: {Math.max(1, Math.round(dispatchInfo.durationSeconds / 60))} min
              </motion.span>
            )}
          </div>

          <AnimatePresence mode="wait">
            {disruptions.length === 0 ? (
              <motion.div
                key="empty"
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                className="p-3 rounded-xl glass-card border border-white/10 text-[12px] text-[#94A3B8]"
              >
                No disruptions logged for {activeCity.name}.
              </motion.div>
            ) : (
              <motion.div
                key="list"
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                className="space-y-2"
              >
                {disruptions.map((item, index) => {
                  const cat = DISRUPTION_CATEGORIES[item.category] || DISRUPTION_CATEGORIES.accident;
                  const isActive = item.active !== false;
                  const isWebcamAlert = item.source?.includes('Camera') || item.source?.includes('Webcam');

                  return (
                    <motion.div
                      key={item.id}
                      initial={{ opacity: 0, x: -20 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: 20 }}
                      transition={{ delay: index * 0.03, duration: 0.25 }}
                      className={`p-2.5 rounded-xl border ${
                        isActive ? 'glass-card border-white/10' : 'glass-card border-white/10 opacity-60'
                      } ${isWebcamAlert ? 'border-[#38BDF8]/30' : ''}`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex items-center gap-1.5">
                          <motion.span
                            initial={{ scale: 0.9 }}
                            animate={{ scale: 1 }}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-semibold uppercase border"
                            style={{
                              backgroundColor: cat.bg.replace('0.18', '0.25'),
                              borderColor: cat.border,
                              color: cat.color,
                            }}
                          >
                            {cat.label} \u00b7 {item.severity}
                          </motion.span>
                          {isWebcamAlert && (
                            <motion.span
                              animate={{ scale: [1, 1.05, 1] }}
                              transition={{ duration: 1.5, repeat: Infinity }}
                              className="flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-mono-tabular font-bold text-[#0EA5E9] bg-[#0EA5E9]/15 border border-[#0EA5E9]/30"
                            >
                              <Zap className="w-3 h-3" />
                              <span>LIVE</span>
                            </motion.span>
                          )}
                        </div>
                      </div>
                      <motion.div
                        initial={{ opacity: 0, y: 2 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.05 }}
                        className="text-[12.5px] font-semibold text-[#F8FAFC] mt-1 truncate"
                      >
                        {item.title}
                      </motion.div>
                      <motion.div
                        initial={{ opacity: 0, y: 2 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.08 }}
                        className="text-[11px] font-mono-tabular text-[#94A3B8] mt-0.5 flex items-center gap-2"
                      >
                        <span>{item.radiusMeters}m \u00b7 {item.activeWindow}</span>
                        <span className="text-[10px] text-[#64748B]">Source: {item.source}</span>
                      </motion.div>

                      <motion.div
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.1 }}
                        className="flex items-center gap-1.5 mt-2 pt-2 border-t border-white/10"
                      >
                        <motion.button
                          type="button"
                          onClick={() => onDispatchPriorityUnit(item)}
                          whileHover={{ scale: 1.02 }}
                          whileTap={{ scale: 0.98 }}
                          className="flex-1 h-10 px-3 rounded-lg border border-white/10 glass-card hover:glass-card-elevated text-[11px] font-medium text-[#F8FAFC] flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Siren className="w-3.5 h-3.5" />
                          <span>Dispatch Unit</span>
                        </motion.button>
                        <motion.button
                          type="button"
                          onClick={() => onToggleDisruption(item.id)}
                          whileHover={{ scale: 1.02 }}
                          whileTap={{ scale: 0.98 }}
                          className="h-10 px-3 rounded-lg border border-white/10 glass-card hover:glass-card-elevated text-[11px] font-medium text-[#10B981] flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{isActive ? 'Resolve' : 'Reopen'}</span>
                        </motion.button>
                        <motion.button
                          type="button"
                          onClick={() => onDeleteDisruption(item.id)}
                          aria-label="Delete disruption"
                          whileHover={{ scale: 1.05, backgroundColor: 'rgba(239, 68, 68, 0.2)', color: '#FCA5A5' }}
                          whileTap={{ scale: 0.95 }}
                          className="h-10 w-10 rounded-lg border border-white/10 glass-card text-[#94A3B8] hover:text-[#FCA5A5] hover:border-[#EF4444]/40 flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </motion.button>
                      </motion.div>
                    </motion.div>
                  );
                })}
              </motion.div>
            )}
          </AnimatePresence>
        </motion.section>
      </div>
    </aside>
  );
}