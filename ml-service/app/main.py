import json
import os
import threading
import time
import uuid
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse, StreamingResponse
from pydantic import BaseModel, Field

from app import config as cfg
from app.pipeline import TrafficPipeline

TIME_RE = r"^([01]?\d|2[0-3]):[0-5]\d$"
STATIC = Path(__file__).parent / "static"
pipeline = TrafficPipeline()


@asynccontextmanager
async def lifespan(app):
    pipeline.start()
    yield
    pipeline.stop()


app = FastAPI(title="TrafficSense AI", lifespan=lifespan)


class EventIn(BaseModel):
    title: str = Field(min_length=1, max_length=60)
    start: str = Field(pattern=TIME_RE)
    end: str = Field(pattern=TIME_RE)


class RainIn(BaseModel):
    mm: float = Field(ge=0, le=50)


class IncidentIn(BaseModel):
    location: str = Field(min_length=1, max_length=80)


_events_lock = threading.Lock()


def _read_events_unlocked():
    path = Path(cfg.EVENTS_FILE)
    if not path.exists():
        return []
    try:
        events = json.loads(path.read_text(encoding="utf-8-sig"))
    except Exception:
        return []
    changed = False
    for e in events:
        if "id" not in e:
            e["id"] = uuid.uuid4().hex[:8]
            changed = True
    if changed:
        _write_events_unlocked(events)
    return events


def _write_events_unlocked(events):
    path = Path(cfg.EVENTS_FILE)
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(events, indent=2), encoding="utf-8")
    os.replace(tmp, path)


def read_events():
    with _events_lock:
        return _read_events_unlocked()


def write_events(events):
    with _events_lock:
        _write_events_unlocked(events)


@app.get("/")
def dashboard():
    return FileResponse(STATIC / "index.html")


@app.get("/api/status")
def status():
    return pipeline.get_state()


@app.get("/api/history")
def history():
    return pipeline.get_history()


@app.get("/api/alerts")
def alerts():
    return pipeline.get_alerts()


@app.get("/api/events")
def list_events():
    return read_events()


@app.post("/api/events")
def add_event(ev: EventIn):
    with _events_lock:
        events = _read_events_unlocked()
        events.append({"id": uuid.uuid4().hex[:8], "title": ev.title, "start": ev.start, "end": ev.end})
        _write_events_unlocked(events)
    pipeline.add_alert("event", f"Control room registered: {ev.title}, {ev.start} to {ev.end}.")
    return events


@app.delete("/api/events/{event_id}")
def delete_event(event_id: str):
    with _events_lock:
        events = _read_events_unlocked()
        idx = next((i for i, e in enumerate(events) if str(e.get("id")) == event_id), None)
        if idx is None:
            raise HTTPException(status_code=404, detail="No such event")
        removed = events.pop(idx)
        _write_events_unlocked(events)
    pipeline.add_alert("event", f"Control room cancelled: {removed.get('title', 'event')}.")
    return events


@app.post("/api/rain")
def set_rain(r: RainIn):
    pipeline.set_rain(r.mm)
    return {"rain_mm": r.mm}


@app.post("/api/incident")
def report_incident(inc: IncidentIn):
    pipeline.add_alert("accident", f"Accident reported by control room: {inc.location}.")
    return {"ok": True}


def mjpeg():
    while True:
        jpg = pipeline.get_jpeg()
        if jpg:
            yield b"--frame\r\nContent-Type: image/jpeg\r\n\r\n" + jpg + b"\r\n"
        time.sleep(0.05)


@app.get("/video")
def video():
    return StreamingResponse(mjpeg(), media_type="multipart/x-mixed-replace; boundary=frame")