import { motion, AnimatePresence } from 'framer-motion';
import { AlertTriangle, X, MapPin } from 'lucide-react';
import { DISRUPTION_CATEGORIES } from '../engine/routeRiskEngine';

export default function AlertToast({ alerts, onDismiss, onFocusAlert }) {
  if (!alerts || alerts.length === 0) return null;

  const topAlert = alerts[0];
  const cat = DISRUPTION_CATEGORIES[topAlert.category] || DISRUPTION_CATEGORIES.accident;

  return (
    <AnimatePresence mode="wait">
      <motion.div
        initial={{ y: -12, opacity: 0, scale: 0.98 }}
        animate={{ y: 0, opacity: 1, scale: 1 }}
        exit={{ y: -12, opacity: 0, scale: 0.98 }}
        transition={{ type: 'spring', stiffness: 400, damping: 35, duration: 0.4 }}
        className="absolute top-3 right-3 z-20 max-w-sm w-[calc(100%-24px)] glass-panel rounded-xl overflow-hidden"
        role="alert"
        aria-live="polite"
      >
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: '100%' }}
          transition={{ duration: 0.3, ease: 'easeOut' }}
          className="h-1 w-full"
          style={{ backgroundColor: topAlert.severity === 'Critical' ? '#EF4444' : '#F59E0B' }}
        />
        <div className="p-3 flex items-start gap-2.5">
          <motion.div
            whileHover={{ scale: 1.08 }}
            whileTap={{ scale: 0.95 }}
            className="w-7 h-7 rounded flex items-center justify-center shrink-0 mt-0.5 border"
            style={{ backgroundColor: cat.bg.replace('0.18', '0.25'), borderColor: cat.border, color: cat.color }}
          >
            <AlertTriangle className="w-4 h-4" />
          </motion.div>

          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <span
                className="text-[10.5px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded border"
                style={{ backgroundColor: cat.bg, borderColor: cat.border, color: cat.color }}
              >
                {topAlert.severity} \u00b7 {cat.label}
              </span>
              {alerts.length > 1 && (
                <span className="text-[10.5px] font-mono-tabular text-[#64748B]">
                  +{alerts.length - 1} more
                </span>
              )}
            </div>
            <motion.p
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1, duration: 0.2 }}
              className="text-[12.5px] font-semibold text-[#F8FAFC] mt-1 truncate"
            >
              {topAlert.title}
            </motion.p>
            <div className="flex items-center gap-3 mt-1.5 text-[11px] text-[#94A3B8]">
              <span className="font-mono-tabular">Radius {topAlert.radiusMeters}m</span>
              {onFocusAlert && (
                <motion.button
                  type="button"
                  onClick={() => onFocusAlert(topAlert)}
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  className="font-medium text-[#38BDF8] underline underline-offset-2 cursor-pointer flex items-center gap-1 px-1 py-0.5 rounded hover:bg-[#38BDF8]/10 transition-colors"
                >
                  <MapPin className="w-3 h-3" />
                  <span>Center Map</span>
                </motion.button>
              )}
            </div>
          </div>

          <motion.button
            type="button"
            onClick={() => onDismiss(topAlert.id)}
            aria-label="Dismiss alert"
            whileHover={{ scale: 1.1, rotate: 12 }}
            whileTap={{ scale: 0.9 }}
            className="text-[#64748B] hover:text-[#F8FAFC] p-0.5 rounded hover:bg-[#FFFFFF]/10 cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </motion.button>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}