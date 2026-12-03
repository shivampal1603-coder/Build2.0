import { useEffect, useRef, useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Video,
  VideoOff,
  Upload,
  Cpu,
  AlertTriangle,
  MapPin,
  X,
  Zap,
} from 'lucide-react';
import { detectTrafficFromCanvas } from '../services/trafficDetector';

const INFERENCE_INTERVAL_MS = 500;
const ANALYSIS_W = 640;
const ANALYSIS_H = 360;

function drawBoundingBoxes(ctx, boxes, canvasWidth, canvasHeight) {
  ctx.clearRect(0, 0, canvasWidth, canvasHeight);
  ctx.lineWidth = 2;
  ctx.font = '11px JetBrains Mono, monospace';
  ctx.textBaseline = 'top';

  boxes.forEach((box) => {
    const x = Math.max(0, Math.min(canvasWidth - box.w, box.x));
    const y = Math.max(0, Math.min(canvasHeight - box.h, box.y));
    const w = Math.min(box.w, canvasWidth - x);
    const h = Math.min(box.h, canvasHeight - y);

    const isHighConf = box.confidence > 0.8;
    const isStalled = box.label === 'stalled' || box.label === 'stalled-vehicle';
    const color = isStalled ? '#EF4444' : isHighConf ? '#22C55E' : '#F59E0B';

    ctx.strokeStyle = color;
    ctx.strokeRect(x, y, w, h);

    const cornerLen = 8;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x, y + cornerLen);
    ctx.lineTo(x, y);
    ctx.lineTo(x + cornerLen, y);
    ctx.moveTo(x + w - cornerLen, y);
    ctx.lineTo(x + w, y);
    ctx.lineTo(x + w, y + cornerLen);
    ctx.moveTo(x, y + h - cornerLen);
    ctx.lineTo(x, y + h);
    ctx.lineTo(x + cornerLen, y + h);
    ctx.moveTo(x + w - cornerLen, y + h);
    ctx.lineTo(x + w, y + h);
    ctx.lineTo(x + w, y + h - cornerLen);
    ctx.stroke();
    ctx.lineWidth = 2;

    const label = `${box.label} ${Math.round(box.confidence * 100)}%`;
    const metrics = ctx.measureText(label);
    const padX = 6, padY = 3;
    ctx.fillStyle = color;
    ctx.fillRect(x, y - 20, metrics.width + padX * 2, 18);
    ctx.fillStyle = '#090E1A';
    ctx.fillText(label, x + padX, y - 18);
  });
}

function drawHUDOverlay(ctx, state, canvasWidth, canvasHeight) {
  const { isLive, cameraName, location, latency, vehicleCount, density, suddenStopFlag, accidentFlag } = state;
  const padding = 12;
  const barHeight = 36;

  ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
  ctx.fillRect(0, 0, canvasWidth, barHeight + padding * 2);

  if (isLive) {
    const pulse = Math.sin(Date.now() / 300) * 0.3 + 0.7;
    ctx.fillStyle = `rgba(239, 68, 68, ${pulse})`;
    ctx.beginPath();
    ctx.arc(padding + 8, padding + 8, 6, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = '#F8FAFC';
  ctx.font = '600 13px JetBrains Mono, monospace';
  ctx.fillText(`${cameraName} \u2022 ${location}`, padding + (isLive ? 22 : 8), padding + 20);

  ctx.font = '500 11px JetBrains Mono, monospace';
  ctx.fillStyle = '#38BDF8';
  ctx.fillText(`${latency}ms`, canvasWidth - padding - 70, padding + 20);

  const stripHeight = 52;
  const stripY = canvasHeight - stripHeight;
  ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
  ctx.fillRect(0, stripY - 4, canvasWidth, stripHeight + 8);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(canvasWidth / 3, stripY);
  ctx.lineTo(canvasWidth / 3, canvasHeight);
  ctx.moveTo(2 * canvasWidth / 3, stripY);
  ctx.lineTo(2 * canvasWidth / 3, canvasHeight);
  ctx.stroke();

  ctx.fillStyle = '#F8FAFC';
  ctx.font = '500 10px Inter, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('DETECTED', canvasWidth / 6, stripY + 16);
  ctx.font = '700 22px JetBrains Mono, monospace';
  ctx.fillStyle = density === 'Heavy' ? '#FCA5A5' : density === 'Moderate' ? '#FCD34D' : '#6EE7B7';
  ctx.fillText(String(vehicleCount), canvasWidth / 6, stripY + 38);

  ctx.font = '500 10px Inter, sans-serif';
  ctx.fillStyle = '#F8FAFC';
  ctx.fillText('DENSITY', canvasWidth / 2, stripY + 16);
  const densityColor = density === 'Heavy' ? '#EF4444' : density === 'Moderate' ? '#F59E0B' : '#10B981';
  ctx.fillStyle = densityColor;
  ctx.font = '600 14px JetBrains Mono, monospace';
  ctx.fillText(density, canvasWidth / 2, stripY + 38);

  ctx.fillStyle = '#F8FAFC';
  ctx.font = '500 10px Inter, sans-serif';
  ctx.fillText('RISK', 5 * canvasWidth / 6, stripY + 16);
  const riskLevel = accidentFlag ? 'CRITICAL' : suddenStopFlag ? 'HIGH' : 'LOW';
  const riskColor = accidentFlag ? '#EF4444' : suddenStopFlag ? '#F59E0B' : '#10B981';
  ctx.fillStyle = riskColor;
  ctx.font = '600 14px JetBrains Mono, monospace';
  ctx.fillText(riskLevel, 5 * canvasWidth / 6, stripY + 38);

  ctx.textAlign = 'left';
}

function renderSyntheticTraffic(canvas, tick, jamMode, vehiclesRef) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;

  // Multi-lane asphalt road
  ctx.fillStyle = '#1E293B';
  ctx.fillRect(0, 0, w, h);

  // Road shoulders
  ctx.fillStyle = '#334155';
  ctx.fillRect(0, 0, w, 20);
  ctx.fillRect(0, h - 20, w, 20);

  // Dashed lane dividers
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 2;
  ctx.setLineDash([24, 20]);
  const lanes = [h * 0.26, h * 0.5, h * 0.74];
  for (const ly of lanes) {
    ctx.beginPath();
    ctx.moveTo(0, ly);
    ctx.lineTo(w, ly);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // Median line
  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(w / 2, 20);
  ctx.lineTo(w / 2, h - 20);
  ctx.stroke();

  const types = [
    { label: 'car', w: 34, h: 16, color: '#E2E8F0', headlight: '#FDE047' },
    { label: 'bus', w: 52, h: 20, color: '#FCD34D', headlight: '#FDE047' },
    { label: 'bike', w: 18, h: 10, color: '#60A5FA', headlight: '#38BDF8' },
  ];

  if (vehiclesRef.current.length === 0) {
    for (let i = 0; i < 8; i++) {
      vehiclesRef.current.push({
        lane: i % 3,
        x: Math.random() * w,
        type: Math.floor(Math.random() * 3),
        speed: 1.5 + Math.random() * 1.5,
      });
    }
  }

  const vehicles = vehiclesRef.current;
  for (const v of vehicles) {
    v.x += v.speed * (jamMode ? 0.15 : 1);
    if (v.x > w + 60) {
      v.x = -60;
      v.type = Math.floor(Math.random() * 3);
      v.speed = 1.5 + Math.random() * 1.5;
    }

    const t = types[v.type];
    const laneY = lanes[v.lane];
    const x = v.x;
    const y = laneY - t.h / 2;

    // Headlights
    ctx.fillStyle = t.headlight;
    ctx.shadowBlur = 10;
    ctx.shadowColor = t.headlight;
    ctx.beginPath();
    ctx.arc(x + t.w - 2, y + 4, 3, 0, Math.PI * 2);
    ctx.arc(x + t.w - 2, y + t.h - 4, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    // Vehicle Body
    ctx.fillStyle = t.color;
    ctx.fillRect(x, y, t.w, t.h);
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 1;
    ctx.strokeRect(x, y, t.w, t.h);
    
    // Windows
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.fillRect(x + t.w * 0.2, y + 2, t.w * 0.6, t.h - 4);
  }

  // Live Junction Timestamp
  ctx.fillStyle = 'rgba(15, 23, 42, 0.8)';
  ctx.fillRect(8, 24, 300, 20);
  ctx.fillStyle = '#F8FAFC';
  ctx.font = '11px JetBrains Mono, monospace';
  const now = new Date();
  ctx.fillText(`CCTV-SYNTH \u2022 ${now.toLocaleTimeString([], { hour12: false })} \u2022 JAM: ${jamMode ? 'ACTIVE' : 'OFF'}`, 14, 38);
}

export default function LiveCameraFeed({
  activeCity,
  cameraLocation,
  onCameraLocationChange,
  onWebcamAlert,
  autoRerouteEnabled,
  onAutoRerouteToggle,
}) {
  const [activeTab, setActiveTab] = useState('webcam');
  const [webcamError, setWebcamError] = useState(null);
  const [videoDevices, setVideoDevices] = useState([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState('');
  const [isWebcamActive, setIsWebcamActive] = useState(false);
  const [uploadedVideoUrl, setUploadedVideoUrl] = useState(null);
  const [sampleJamMode, setSampleJamMode] = useState(false);
  const [telemetry, setTelemetry] = useState({ vehicleCount: '--', density: '--', risk: '--' });
  const [lastInferenceTime, setLastInferenceTime] = useState(0);

  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const overlayCanvasRef = useRef(null);
  const sampleCanvasRef = useRef(null);
  const containerRef = useRef(null);
  const streamRef = useRef(null);
  const objectUrlRef = useRef(null);
  const inferenceIntervalRef = useRef(null);
  const overlayAnimationRef = useRef(null);
  const sampleAnimRef = useRef(null);
  const tickRef = useRef(0);
  const previousFrameDataRef = useRef(null);
  const latestResultRef = useRef(null);
  const consecutiveHeavyFramesRef = useRef(0);
  const consecutiveStopFramesRef = useRef(0);
  const sampleVehiclesRef = useRef([]);

  const refreshDevices = useCallback(async () => {
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const videoInputs = devices.filter((d) => d.kind === 'videoinput');
      setVideoDevices(videoInputs);
      if (videoInputs.length > 0 && !selectedDeviceId) {
        setSelectedDeviceId(videoInputs[0].deviceId);
      }
    } catch (e) {
      console.warn('Camera enumeration failed:', e);
    }
  }, [selectedDeviceId]);

  useEffect(() => { refreshDevices(); }, [refreshDevices]);

  const stopAllTracks = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
      videoRef.current.src = '';
    }
    setIsWebcamActive(false);
  }, []);

  const revokeObjectUrl = useCallback(() => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    setUploadedVideoUrl(null);
  }, []);

  const cleanup = useCallback(() => {
    if (inferenceIntervalRef.current) clearInterval(inferenceIntervalRef.current);
    if (overlayAnimationRef.current) cancelAnimationFrame(overlayAnimationRef.current);
    if (sampleAnimRef.current) cancelAnimationFrame(sampleAnimRef.current);
    stopAllTracks();
    revokeObjectUrl();
    previousFrameDataRef.current = null;
    latestResultRef.current = null;
    consecutiveHeavyFramesRef.current = 0;
    consecutiveStopFramesRef.current = 0;
  }, [stopAllTracks, revokeObjectUrl]);

  useEffect(() => { return () => cleanup(); }, [cleanup]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        const w = Math.max(1, Math.floor(width));
        const h = Math.max(1, Math.floor(height));
        if (overlayCanvasRef.current) {
          overlayCanvasRef.current.width = w;
          overlayCanvasRef.current.height = h;
        }
        if (sampleCanvasRef.current) {
          sampleCanvasRef.current.width = w;
          sampleCanvasRef.current.height = h;
        }
      }
    });
    ro.observe(container);
    return () => ro.disconnect();
  }, []);

  const toggleWebcam = async () => {
    if (isWebcamActive) { stopAllTracks(); return; }
    setWebcamError(null);
    stopAllTracks();
    revokeObjectUrl();
    try {
      const constraints = {
        video: selectedDeviceId ? { deviceId: { ideal: selectedDeviceId } } : true,
        audio: false,
      };
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await new Promise((r) => { videoRef.current.onloadedmetadata = r; });
        await videoRef.current.play();
      }
      setIsWebcamActive(true);
      await refreshDevices();
    } catch (err) {
      setWebcamError('Unable to access camera. Check permissions.');
      stopAllTracks();
    }
  };

  const handleVideoUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    stopAllTracks();
    revokeObjectUrl();
    const url = URL.createObjectURL(file);
    objectUrlRef.current = url;
    setUploadedVideoUrl(url);
    if (videoRef.current) {
      videoRef.current.srcObject = null;
      videoRef.current.src = url;
      videoRef.current.loop = true;
      videoRef.current.play().catch(console.error);
    }
  };

  useEffect(() => {
    const runInference = async () => {
      const analysisCanvas = canvasRef.current;
      const video = videoRef.current;
      const sampleCanvas = sampleCanvasRef.current;
      if (!analysisCanvas) return;
      const ctx = analysisCanvas.getContext('2d');
      analysisCanvas.width = ANALYSIS_W;
      analysisCanvas.height = ANALYSIS_H;
      let source = null;
      if (activeTab === 'webcam' && isWebcamActive) source = video;
      else if (activeTab === 'upload' && uploadedVideoUrl) source = video;
      else if (activeTab === 'sample') source = sampleCanvas;
      if (!source || (source instanceof HTMLVideoElement && source.readyState < 2)) return;
      ctx.drawImage(source, 0, 0, ANALYSIS_W, ANALYSIS_H);
      const startTime = performance.now();
      const result = await detectTrafficFromCanvas(analysisCanvas, {
        isLive: true,
        previousFrameData: previousFrameDataRef.current,
      });
      if (result) {
        previousFrameDataRef.current = result.frameData;
        latestResultRef.current = result;
        setLastInferenceTime(Math.round(performance.now() - startTime));
        setTelemetry({
          vehicleCount: result.vehicleCount,
          density: result.density,
          risk: result.accidentFlag ? 'CRITICAL' : result.suddenStopFlag ? 'HIGH' : 'LOW',
        });
        if (autoRerouteEnabled && (activeTab === 'webcam' || activeTab === 'sample')) {
          if (result.density === 'Heavy') consecutiveHeavyFramesRef.current++;
          else consecutiveHeavyFramesRef.current = 0;
          if (consecutiveHeavyFramesRef.current >= 4) {
            onWebcamAlert({ ...result, location: cameraLocation, reason: 'Heavy Congestion' });
            consecutiveHeavyFramesRef.current = 0;
          }
        }
      }
    };
    inferenceIntervalRef.current = setInterval(runInference, INFERENCE_INTERVAL_MS);
    return () => clearInterval(inferenceIntervalRef.current);
  }, [activeTab, isWebcamActive, uploadedVideoUrl, autoRerouteEnabled, cameraLocation, onWebcamAlert]);

  useEffect(() => {
    const renderOverlay = () => {
      const canvas = overlayCanvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      const { width: w, height: h } = canvas;
      const result = latestResultRef.current;
      const scaledBoxes = (result?.boxes || []).map(b => ({
        ...b,
        x: (b.x / ANALYSIS_W) * w, y: (b.y / ANALYSIS_H) * h,
        w: (b.w / ANALYSIS_W) * w, h: (b.h / ANALYSIS_H) * h,
      }));
      drawBoundingBoxes(ctx, scaledBoxes, w, h);
      drawHUDOverlay(ctx, {
        isLive: activeTab === 'webcam' || activeTab === 'sample',
        cameraName: activeTab === 'sample' ? 'CAM-SYNTH' : 'VIDEO-FEED',
        location: `${cameraLocation.lat.toFixed(4)}, ${cameraLocation.lon.toFixed(4)}`,
        latency: lastInferenceTime,
        vehicleCount: telemetry.vehicleCount,
        density: telemetry.density,
        suddenStopFlag: result?.suddenStopFlag || false,
        accidentFlag: result?.accidentFlag || false,
      }, w, h);
      overlayAnimationRef.current = requestAnimationFrame(renderOverlay);
    };
    overlayAnimationRef.current = requestAnimationFrame(renderOverlay);
    return () => cancelAnimationFrame(overlayAnimationRef.current);
  }, [activeTab, cameraLocation, telemetry, lastInferenceTime]);

  useEffect(() => {
    if (activeTab !== 'sample') return;
    const tick = () => {
      if (sampleCanvasRef.current) {
        renderSyntheticTraffic(sampleCanvasRef.current, tickRef.current, sampleJamMode, sampleVehiclesRef);
        tickRef.current++;
      }
      sampleAnimRef.current = requestAnimationFrame(tick);
    };
    sampleAnimRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(sampleAnimRef.current);
  }, [activeTab, sampleJamMode]);

  return (
    <div className="space-y-3">
      <div className="flex gap-1 glass-card p-1 rounded-lg border border-white/10" role="tablist">
        {[
          { id: 'webcam', label: 'Live Webcam', icon: Video },
          { id: 'upload', label: 'Upload Clip', icon: Upload },
          { id: 'sample', label: 'Sample CCTV', icon: Cpu },
        ].map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => { setActiveTab(id); cleanup(); }}
            className={`flex-1 flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-md text-[11px] font-medium transition-all ${
              activeTab === id ? 'bg-[#0EA5E9]/20 text-[#38BDF8] border border-[#38BDF8]/30' : 'text-[#94A3B8]'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      <div className="min-h-[60px]">
        {activeTab === 'webcam' && (
          <div className="flex gap-2">
            <select
              value={selectedDeviceId}
              onChange={(e) => setSelectedDeviceId(e.target.value)}
              disabled={isWebcamActive}
              className="flex-1 h-9 px-3 text-[12px] glass-input rounded-lg"
            >
              {videoDevices.map((d) => <option key={d.deviceId} value={d.deviceId}>{d.label || `Camera ${d.deviceId.slice(0,5)}`}</option>)}
            </select>
            <button
              onClick={toggleWebcam}
              className={`px-4 rounded-lg font-medium text-[11px] flex items-center gap-2 ${isWebcamActive ? 'bg-red-500 text-white' : 'bg-[#0EA5E9] text-white'}`}
            >
              {isWebcamActive ? <VideoOff className="w-3.5 h-3.5" /> : <Video className="w-3.5 h-3.5" />}
              {isWebcamActive ? 'Stop' : 'Start'}
            </button>
          </div>
        )}
        {activeTab === 'upload' && (
          <div className="space-y-2">
            <input type="file" id="vid-up" accept="video/*" className="hidden" onChange={handleVideoUpload} />
            <label htmlFor="vid-up" className="block w-full h-12 rounded-lg border-2 border-dashed border-white/10 glass-card hover:border-[#38BDF8]/50 flex items-center justify-center cursor-pointer">
              <Upload className="w-4 h-4 text-[#38BDF8] mr-2" />
              <span className="text-[11px] text-[#F8FAFC]">Choose Traffic Video (.mp4 / .webm)</span>
            </label>
            {uploadedVideoUrl && <div className="text-[10px] text-[#94A3B8] px-1">Clip Ready: Analyzing loop...</div>}
          </div>
        )}
        {activeTab === 'sample' && (
          <div className="flex items-center justify-between p-2 glass-card rounded-lg border border-white/10">
            <span className="text-[11px] text-[#F8FAFC]">Synthetic Intersection Simulator</span>
            <button
              onClick={() => setSampleJamMode(!sampleJamMode)}
              className={`px-3 py-1 rounded-lg text-[10px] font-bold ${sampleJamMode ? 'bg-red-500/20 text-red-400' : 'bg-emerald-500/20 text-emerald-400'}`}
            >
              {sampleJamMode ? 'STOP JAM' : 'STALL TRAFFIC'}
            </button>
          </div>
        )}
      </div>

      <div ref={containerRef} className="relative rounded-xl border border-white/10 overflow-hidden bg-[#090E1A] aspect-video">
        <video ref={videoRef} autoPlay playsInline muted className={`absolute inset-0 w-full h-full object-cover ${(activeTab === 'webcam' && isWebcamActive) || (activeTab === 'upload' && uploadedVideoUrl) ? 'opacity-100' : 'opacity-0'}`} />
        <canvas ref={sampleCanvasRef} className={`absolute inset-0 w-full h-full ${activeTab === 'sample' ? 'opacity-100' : 'opacity-0'}`} />
        <canvas ref={overlayCanvasRef} className="absolute inset-0 w-full h-full pointer-events-none" />
        <canvas ref={canvasRef} className="hidden" />
        {!isWebcamActive && activeTab === 'webcam' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center text-[#64748B] bg-[#090E1A]/60">
            <Video className="w-8 h-8 mb-2 opacity-20" />
            <span className="text-[10px]">Webcam Offline</span>
          </div>
        )}
      </div>

      <div className="p-3 rounded-xl glass-card border border-white/10 space-y-2">
        <div className="grid grid-cols-3 gap-2">
          {[
            { label: 'COUNT', value: telemetry.vehicleCount },
            { label: 'DENSITY', value: telemetry.density },
            { label: 'RISK', value: telemetry.risk },
          ].map((stat) => (
            <div key={stat.label} className="bg-white/5 rounded-lg p-2 text-center border border-white/5">
              <div className="text-[9px] text-[#64748B] mb-0.5">{stat.label}</div>
              <div className="text-[13px] font-bold text-[#F8FAFC]">{stat.value}</div>
            </div>
          ))}
        </div>
        <button
          onClick={() => onWebcamAlert({ vehicleCount: telemetry.vehicleCount, density: telemetry.density, location: cameraLocation })}
          className="w-full h-9 rounded-lg bg-red-500 text-white text-[11px] font-bold flex items-center justify-center gap-1.5"
        >
          <AlertTriangle className="w-3.5 h-3.5" />
          BROADCAST WEBCAM ALERT NOW
        </button>
      </div>
    </div>
  );
}