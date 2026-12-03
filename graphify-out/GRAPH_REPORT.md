# Graph Report - Build2.0  (2026-12-01)

## Corpus Check
- 81 files · ~16,574 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 6 file(s) not represented in the graph (top: .ipynb 4, (none) 1, .example 1)

## Summary
- 478 nodes · 656 edges · 40 communities (10 shown, 30 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 21 edges (avg confidence: 0.86)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `9763943e`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- accident_test/args.yaml
- vehicle_yolo/args.yaml
- pathlib
- main.py
- clean_dataset.py
- CongestionForecaster
- OmniOracle (TrafficSense AI)
- App.jsx
- ControlRoomSidebar.jsx
- package.json

## God Nodes (most connected - your core abstractions)
1. `TrafficPipeline` - 19 edges
2. `CongestionForecaster` - 16 edges
3. `App()` - 13 edges
4. `react` - 8 edges
5. `detectTrafficFromCanvas()` - 8 edges
6. `_read_events_unlocked()` - 7 edges
7. `_write_events_unlocked()` - 7 edges
8. `add_event()` - 7 edges
9. `lucide-react` - 6 edges
10. `CityMap()` - 6 edges

## Surprising Connections (you probably didn't know these)
- `TrafficPipeline` --uses--> `CongestionForecaster`  [INFERRED]
  ml-service/app/pipeline.py → ml-service/app/ml/congestion.py
- `App()` --calls--> `ControlRoomSidebar()`  [EXTRACTED]
  frontend/src/App.jsx → frontend/src/components/ControlRoomSidebar.jsx
- `TestCongestionEvents` --uses--> `CongestionForecaster`  [INFERRED]
  ml-service/tests/test_app.py → ml-service/app/ml/congestion.py
- `TestPipelineState` --uses--> `TrafficPipeline`  [INFERRED]
  ml-service/tests/test_app.py → ml-service/app/pipeline.py
- `App()` --calls--> `AlertToast()`  [EXTRACTED]
  frontend/src/App.jsx → frontend/src/components/AlertToast.jsx

## Import Cycles
- None detected.

## Communities (40 total, 30 thin omitted)

### Community 0 - "accident_test/args.yaml"
Cohesion: 0.02
Nodes (116): agnostic_nms, amp, angle, augment, auto_augment, batch, bgr, box (+108 more)

### Community 1 - "vehicle_yolo/args.yaml"
Cohesion: 0.02
Nodes (115): agnostic_nms, amp, angle, augment, auto_augment, batch, bgr, box (+107 more)

### Community 2 - "pathlib"
Cohesion: 0.07
Nodes (4): level_of(), TestEventsAPI, bump(), scores()

### Community 3 - "main.py"
Cohesion: 0.08
Nodes (21): add_event(), alerts(), dashboard(), delete_event(), EventIn, history(), IncidentIn, lifespan() (+13 more)

### Community 4 - "clean_dataset.py"
Cohesion: 0.22
Nodes (7): check(), find_splits(), fix_labels(), md5(), remove_cross_split_duplicates(), splits(), digest()

### Community 5 - "CongestionForecaster"
Cohesion: 0.19
Nodes (3): CongestionForecaster, TestCongestionEvents, replay()

### Community 6 - "OmniOracle (TrafficSense AI)"
Cohesion: 0.29
Nodes (6): Known limits, OmniOracle (TrafficSense AI), Repository layout, Run the camera demo, Setup, Status

### Community 9 - "App.jsx"
Cohesion: 0.12
Nodes (28): App(), loadRoutes(), AlertToast(), CityMap(), createPinIcon(), MapClickHandler(), MapViewportController(), DriverSidebar() (+20 more)

### Community 10 - "ControlRoomSidebar.jsx"
Cohesion: 0.44
Nodes (8): ControlRoomSidebar(), analyzeCanvasPixels(), canvasToOnnxTensor(), classifyDensity(), detectTrafficFromCanvas(), loadOnnxDetector(), renderSampleFeedToCanvas(), SAMPLE_CAMERA_FEEDS

### Community 18 - "package.json"
Cohesion: 0.09
Nodes (28): dependencies, framer-motion@^14.14.0, leaflet@^1.9.4, lucide-react@^0.468.0, onnxruntime-web@^1.20.1, react@^18.3.1, react-dom@^18.3.1, react-leaflet@^4.2.1 (+20 more)

## Knowledge Gaps
- **30 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `CongestionForecaster` connect `CongestionForecaster` to `pathlib`, `main.py`?**
  _High betweenness centrality (0.013) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `TrafficPipeline` (e.g. with `CongestionForecaster` and `TestPipelineState`) actually correct?**
  _`TrafficPipeline` has 2 INFERRED edges - model-reasoned connections that need verification._
- **Should `accident_test/args.yaml` be split into smaller, more focused modules?**
  _Cohesion score 0.017094017094017096 - nodes in this community are weakly interconnected._
- **Why does `TrafficPipeline` connect `main.py` to `pathlib`, `CongestionForecaster`?**
  _High betweenness centrality (0.013) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `CongestionForecaster` (e.g. with `TrafficPipeline` and `TestCongestionEvents`) actually correct?**
  _`CongestionForecaster` has 2 INFERRED edges - model-reasoned connections that need verification._
- **Should `vehicle_yolo/args.yaml` be split into smaller, more focused modules?**
  _Cohesion score 0.017241379310344827 - nodes in this community are weakly interconnected._
- **Why does `react` connect `App.jsx` to `package.json`, `ControlRoomSidebar.jsx`?**
  _High betweenness centrality (0.006) - this node is a cross-community bridge._