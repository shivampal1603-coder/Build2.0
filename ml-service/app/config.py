# Settings for the TrafficSense AI service. Paths are relative to the Build folder.

SOURCE = "data/raw/archive3.0/Traffic Dataset/images/test/Video11.mp4"   # 0 = laptop webcam, or a video path, or an rtsp/http address
VEHICLE_MODEL = "ml-service/models/vehicle_yolo/weights/best.pt"
ACCIDENT_MODEL = "ml-service/models/accident_best.pt"
CONGESTION_MODEL = "ml-service/models/congestion_xgb.json"
EVENTS_FILE = "data/events.json"

LOW, HIGH = 16, 22           # vehicles in view: below LOW = light, above HIGH = heavy (set per camera)
VEH_CONF = 0.25              # vehicle detection confidence
ACC_CONF = 0.5               # accident detection confidence
ACC_EVERY = 3                # run the accident model on every 3rd frame
MAX_W = 1280                 # frames wider than this are shrunk before detection
STREAM_W = 960               # width of the video sent to the browser

SECONDS_PER_READING = 5      # DEMO: every 5 s of video counts as one 5-minute reading (1 s = 1 min)
SIM_START = "16:30"          # demo clock start time, or None to start at the current time
CAM_PEAK = 20                # vehicles in view that count as a busy hour for this camera
LOOP_VIDEO = True            # replay a video file when it ends