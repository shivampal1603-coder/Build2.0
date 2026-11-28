# OmniOracle (TrafficSense AI)

AI-based predictive traffic management system. It detects and counts vehicles from
road cameras, detects possible accidents, forecasts congestion and (planned) suggests
routes for drivers and police.

## Status
- Accident detection (YOLOv8n): trained. Test set: mAP50 0.782, precision 0.765, recall 0.681
- Vehicle detection (YOLOv8s, 7 classes: car, van, truck, bus, motorbike, auto_rickshaw,
  non_motorised): trained. Validation mAP50 0.68
- Live camera demo with traffic level and baseline forecast: working
- Congestion forecast model, risk model, routing, API, gateway, frontend: in progress

## Known limits
- Two-wheelers and vans are the weakest classes
- The accident model can fire on parked or crowded stopped vehicles, so alerts need a
  time rule and motion checks
- The congestion model is trained on simulated traffic until real camera counts are logged

## Setup
1. Install PyTorch first from https://pytorch.org (choose your CUDA version or CPU).
2. `cd ml-service`, then `pip install -r requirements.txt`
3. Datasets go in `data/raw` (not stored in this repository).
4. Model weights are not stored here. Put them in `ml-service/models`
   (`accident_best.pt`, `vehicle_yolo/weights/best.pt`).

## Run the camera demo
`python ml-service/training/live_traffic.py`
Set `SOURCE` at the top of the file: 0 for a webcam, or a path to a video file.

## Repository layout
- `ml-service/` Python code: training scripts, models, inference
- `gateway/` Node.js gateway (planned)
- `frontend/` React web interface (planned)
- `docs/` synopsis and report
- `notebooks/` exploration notebooks
