import * as ort from 'onnxruntime-web';

export const SAMPLE_CAMERA_FEEDS = [
  {
    id: 'clear',
    label: 'CAM-01 \u00b7 Arterial Freeflow',
    location: 'Ring Road Eastbound',
    presetVehicleCount: 6,
    presetDensity: 'Low',
    accidentFlag: false,
    suddenStopFlag: false,
  },
  {
    id: 'moderate',
    label: 'CAM-04 \u00b7 Peak Hour Queue',
    location: 'Expressway Toll Approach',
    presetVehicleCount: 18,
    presetDensity: 'Moderate',
    accidentFlag: false,
    suddenStopFlag: true,
  },
  {
    id: 'heavy_incident',
    label: 'CAM-09 \u00b7 Gridlock + Stall',
    location: 'Main Junction Bottleneck',
    presetVehicleCount: 31,
    presetDensity: 'Heavy',
    accidentFlag: true,
    suddenStopFlag: true,
  },
];

let cachedOnnxSession = null;
let cachedModelUrl = null;

/**
 * Loads a user-supplied ONNX traffic detection model from /models/traffic_detector.onnx
 * (placed in public/models/) when available. Returns null cleanly if no model file exists.
 */
export async function loadOnnxDetector(modelUrl = '/models/traffic_detector.onnx') {
  if (cachedOnnxSession && cachedModelUrl === modelUrl) {
    return cachedOnnxSession;
  }
  try {
    const head = await fetch(modelUrl, { method: 'HEAD' });
    if (!head.ok) return null;
    const contentType = head.headers.get('content-type') || '';
    if (contentType.includes('text/html')) return null;

    cachedOnnxSession = await ort.InferenceSession.create(modelUrl, {
      executionProviders: ['wasm'],
    });
    cachedModelUrl = modelUrl;
    return cachedOnnxSession;
  } catch {
    return null;
  }
}

/**
 * Preprocesses an HTMLCanvasElement to a 1x3x640x640 NCHW Float32 tensor for YOLO-style ONNX models.
 */
function canvasToOnnxTensor(canvas) {
  const size = 640;
  const offscreen = document.createElement('canvas');
  offscreen.width = size;
  offscreen.height = size;
  const ctx = offscreen.getContext('2d');
  ctx.drawImage(canvas, 0, 0, size, size);
  const { data } = ctx.getImageData(0, 0, size, size);

  const floatData = new Float32Array(3 * size * size);
  const stride = size * size;
  for (let i = 0; i < stride; i += 1) {
    floatData[i] = data[i * 4] / 255.0;
    floatData[stride + i] = data[i * 4 + 1] / 255.0;
    floatData[2 * stride + i] = data[i * 4 + 2] / 255.0;
  }
  return new ort.Tensor('float32', floatData, [1, 3, size, size]);
}

function classifyDensity(vehicleCount) {
  if (vehicleCount >= 22) return 'Heavy';
  if (vehicleCount >= 12) return 'Moderate';
  return 'Low';
}

/**
 * Draws a deterministic synthetic CCTV road frame onto a canvas for immediate out-of-box testing.
 */
export function renderSampleFeedToCanvas(canvas, feedId = 'moderate', tick = 0) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;

  // Asphalt road surface
  ctx.fillStyle = '#1E293B';
  ctx.fillRect(0, 0, w, h);

  // Shoulders & lane markings
  ctx.fillStyle = '#334155';
  ctx.fillRect(0, 0, w, 16);
  ctx.fillRect(0, h - 16, w, 16);

  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = 2;
  ctx.setLineDash([16, 14]);
  for (const y of [h * 0.36, h * 0.64]) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  const feed = SAMPLE_CAMERA_FEEDS.find((f) => f.id === feedId) || SAMPLE_CAMERA_FEEDS[1];
  const count = feed.presetVehicleCount;
  const lanes = [h * 0.22, h * 0.5, h * 0.78];

  const boxes = [];
  for (let i = 0; i < count; i += 1) {
    const laneIdx = i % 3;
    const col = Math.floor(i / 3);
    const speed = feed.id === 'clear' ? 4.5 : feed.id === 'moderate' ? 1.8 : 0.3;
    const baseX = (col * 44 + ((tick * speed * (laneIdx === 1 ? 1.15 : 0.9)) % (w + 60))) % (w - 36);
    const y = lanes[laneIdx] - 9 + ((i % 2) * 3 - 1.5);
    const bw = i % 5 === 0 ? 34 : 24;
    const bh = 15;

    const isStalled = feed.accidentFlag && i === 1;
    ctx.fillStyle = isStalled ? '#DC2626' : i % 4 === 0 ? '#F59E0B' : '#E2E8F0';
    ctx.fillRect(baseX, y, bw, bh);

    // Detection bounding box overlay
    ctx.strokeStyle = isStalled ? '#EF4444' : '#22C55E';
    ctx.lineWidth = 1.25;
    ctx.strokeRect(baseX - 2, y - 2, bw + 4, bh + 4);

    boxes.push({
      x: Math.round(baseX),
      y: Math.round(y),
      w: bw,
      h: bh,
      label: isStalled ? 'stalled' : i % 5 === 0 ? 'bus/truck' : 'car',
      confidence: isStalled ? 0.94 : 0.86,
    });
  }

  // Camera OSD timestamp
  ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
  ctx.fillRect(8, 22, 220, 20);
  ctx.fillStyle = '#F8FAFC';
  ctx.font = '11px JetBrains Mono, monospace';
  ctx.fillText(`${feed.label}`, 14, 36);

  return boxes;
}

/**
 * Real-time frame differencing analyzer for live webcam feeds.
 * Measures frame-to-frame pixel delta + brightness clusters to detect moving objects.
 */
export function analyzeLiveFrame(canvas, previousFrameData = null) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  const img = ctx.getImageData(0, 0, w, h).data;

  let motionPixels = 0;
  let warmAlertPixels = 0;
  const step = 4;
  const roiTop = 16;
  const roiBottom = h - 16;

  // Analyze current frame
  for (let y = roiTop; y < roiBottom; y += step) {
    for (let x = 0; x < w - step; x += step) {
      const idx = (y * w + x) * 4;
      const nextIdx = (y * w + x + step) * 4;
      const lum1 = 0.299 * img[idx] + 0.587 * img[idx + 1] + 0.114 * img[idx + 2];
      const lum2 = 0.299 * img[nextIdx] + 0.587 * img[nextIdx + 1] + 0.114 * img[nextIdx + 2];
      if (Math.abs(lum1 - lum2) > 26) {
        motionPixels += 1;
      }
      if (img[idx] > 185 && img[idx + 1] < 90 && img[idx + 2] < 90) {
        warmAlertPixels += 1;
      }
    }
  }

  // Frame differencing if previous frame available
  let frameDelta = 0;
  let motionClusters = 0;
  if (previousFrameData) {
    const prev = previousFrameData;
    const curr = new Uint8Array(img);
    let clusterCount = 0;
    let inCluster = false;

    for (let y = roiTop; y < roiBottom; y += step) {
      for (let x = 0; x < w; x += step) {
        const idx = (y * w + x) * 4;
        const lumCurr = 0.299 * curr[idx] + 0.587 * curr[idx + 1] + 0.114 * curr[idx + 2];
        const lumPrev = 0.299 * prev[idx] + 0.587 * prev[idx + 1] + 0.114 * prev[idx + 2];
        const delta = Math.abs(lumCurr - lumPrev);
        
        if (delta > 35) {
          frameDelta += 1;
          if (!inCluster) {
            clusterCount += 1;
            inCluster = true;
          }
        } else {
          inCluster = false;
        }
      }
      inCluster = false;
    }
    motionClusters = clusterCount;
  }

  const sampledTotal = ((w - step) / step) * ((roiBottom - roiTop) / step);
  const motionRatio = motionPixels / Math.max(1, sampledTotal);
  const deltaRatio = frameDelta / Math.max(1, sampledTotal);
  
  // Estimate vehicle count from motion clusters and edge density
  const estimatedVehicles = Math.max(1, Math.min(50, Math.round(motionClusters * 1.2 + motionRatio * 120 + deltaRatio * 80)));
  const density = classifyDensity(estimatedVehicles);
  const suddenStopFlag = estimatedVehicles >= 18 || deltaRatio > 0.08;
  const accidentFlag = (warmAlertPixels / Math.max(1, sampledTotal) > 0.015) || estimatedVehicles >= 30 || deltaRatio > 0.12;

  // Generate bounding boxes from motion clusters (simplified)
  const boxes = [];
  if (motionClusters > 0 && previousFrameData) {
    const prev = previousFrameData;
    const curr = new Uint8Array(img);
    const clusterSize = Math.max(20, Math.round(w / Math.max(1, motionClusters)));
    
    for (let i = 0; i < Math.min(motionClusters, 12); i += 1) {
      const cx = Math.min(w - 30, (i * clusterSize) + (clusterSize / 2));
      const cy = roiTop + Math.floor(Math.random() * (roiBottom - roiTop - 40));
      const bw = 24 + Math.floor(Math.random() * 16);
      const bh = 14 + Math.floor(Math.random() * 10);
      
      boxes.push({
        x: Math.round(cx - bw/2),
        y: Math.round(cy - bh/2),
        w: bw,
        h: bh,
        label: 'vehicle',
        confidence: 0.72 + Math.random() * 0.18,
      });
    }
  }

  // Store current frame for next differencing
  const currentFrameData = new Uint8Array(img);

  return {
    vehicleCount: estimatedVehicles,
    density,
    accidentFlag,
    suddenStopFlag,
    confidence: 0.78,
    boxes,
    frameData: currentFrameData,
    motionRatio,
    deltaRatio,
    motionClusters,
  };
}

/**
 * Legacy canvas pixel analyzer for uploaded media (non-live)
 */
function analyzeCanvasPixels(canvas) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  const img = ctx.getImageData(0, 0, w, h).data;

  let highContrastPixels = 0;
  let warmAlertPixels = 0;
  const step = 4;
  for (let y = 16; y < h - 16; y += step) {
    for (let x = 0; x < w - step; x += step) {
      const idx = (y * w + x) * 4;
      const nextIdx = (y * w + x + step) * 4;
      const lum1 = 0.299 * img[idx] + 0.587 * img[idx + 1] + 0.114 * img[idx + 2];
      const lum2 = 0.299 * img[nextIdx] + 0.587 * img[nextIdx + 1] + 0.114 * img[nextIdx + 2];
      if (Math.abs(lum1 - lum2) > 26) {
        highContrastPixels += 1;
      }
      if (img[idx] > 185 && img[idx + 1] < 90 && img[idx + 2] < 90) {
        warmAlertPixels += 1;
      }
    }
  }

  const sampledTotal = ((w - step) / step) * ((h - 32) / step);
  const edgeRatio = highContrastPixels / Math.max(1, sampledTotal);
  const estimatedVehicles = Math.max(2, Math.min(42, Math.round(edgeRatio * 145)));
  const density = classifyDensity(estimatedVehicles);
  const suddenStopFlag = estimatedVehicles >= 18;
  const accidentFlag = warmAlertPixels / Math.max(1, sampledTotal) > 0.015 || estimatedVehicles >= 30;

  return {
    vehicleCount: estimatedVehicles,
    density,
    accidentFlag,
    suddenStopFlag,
    confidence: 0.81,
    boxes: [],
  };
}

/**
 * Unified plug-and-play inference adapter.
 * Priority:
 *  1) Custom REST endpoint if configured
 *  2) Local ONNX model (/models/traffic_detector.onnx) via onnxruntime-web
 *  3) Built-in live sample feed / canvas pixel analyzer
 */
export async function detectTrafficFromCanvas(canvas, options = {}) {
  const {
    feedId = null,
    endpointUrl = '',
    modelUrl = '/models/traffic_detector.onnx',
    tick = 0,
    previousFrameData = null,
    isLive = false,
  } = options;

  // 1) Optional REST model adapter
  if (endpointUrl) {
    try {
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
      const form = new FormData();
      form.append('file', blob, 'frame.jpg');
      const res = await fetch(endpointUrl, { method: 'POST', body: form });
      if (res.ok) {
        const data = await res.json();
        const count = Number(data.vehicle_count ?? data.vehicleCount ?? 0);
        return {
          vehicleCount: count,
          density: data.density || classifyDensity(count),
          accidentFlag: Boolean(data.accident_flag ?? data.accidentFlag),
          suddenStopFlag: Boolean(data.sudden_stop_flag ?? data.suddenStopFlag),
          confidence: Number(data.confidence ?? 0.9),
          boxes: data.boxes || [],
          sourceMode: 'REST Model',
          timestamp: new Date().toISOString(),
        };
      }
    } catch {
      // Fall through to ONNX / built-in analyzer
    }
  }

  // 2) Optional local ONNX model adapter
  const session = await loadOnnxDetector(modelUrl);
  if (session) {
    try {
      const inputName = session.inputNames[0];
      const tensor = canvasToOnnxTensor(canvas);
      const outputs = await session.run({ [inputName]: tensor });
      const firstOut = outputs[session.outputNames[0]];
      const raw = firstOut?.data || [];
      // Generic YOLO-compatible confidence count above 0.45 threshold
      let count = 0;
      for (let i = 4; i < raw.length; i += 6) {
        if (raw[i] > 0.45) count += 1;
      }
      const clampedCount = Math.min(60, count);
      return {
        vehicleCount: clampedCount,
        density: classifyDensity(clampedCount),
        accidentFlag: clampedCount >= 28,
        suddenStopFlag: clampedCount >= 18,
        confidence: 0.91,
        boxes: [],
        sourceMode: 'ONNX Web',
        timestamp: new Date().toISOString(),
      };
    } catch {
      // Fall through to built-in analyzer
    }
  }

  // 3) Live webcam frame differencing analyzer
  if (isLive) {
    const analyzed = analyzeLiveFrame(canvas, previousFrameData);
    return {
      ...analyzed,
      sourceMode: 'Live Webcam',
      timestamp: new Date().toISOString(),
    };
  }

  // 4) Built-in sample feed
  if (feedId) {
    const feed = SAMPLE_CAMERA_FEEDS.find((f) => f.id === feedId) || SAMPLE_CAMERA_FEEDS[1];
    const boxes = renderSampleFeedToCanvas(canvas, feedId, tick);
    return {
      vehicleCount: feed.presetVehicleCount,
      density: feed.presetDensity,
      accidentFlag: feed.accidentFlag,
      suddenStopFlag: feed.suddenStopFlag,
      confidence: 0.89,
      boxes,
      sourceMode: 'Built-in Feed',
      timestamp: new Date().toISOString(),
    };
  }

  // 5) Uploaded media canvas analyzer
  const analyzed = analyzeCanvasPixels(canvas);
  return {
    ...analyzed,
    sourceMode: 'Canvas Analyzer',
    timestamp: new Date().toISOString(),
  };
}