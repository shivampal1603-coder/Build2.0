import json
import sys
import tempfile
import unittest
from datetime import datetime
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app import config as cfg
from app import main
from app.ml.congestion import CongestionForecaster
from app.pipeline import TrafficPipeline


class TestCongestionEvents(unittest.TestCase):
    def _make_forecaster(self, events):
        tmp = tempfile.NamedTemporaryFile("w", suffix=".json", delete=False, encoding="utf-8")
        json.dump(events, tmp)
        tmp.close()
        self.addCleanup(lambda: Path(tmp.name).unlink(missing_ok=True))
        fc = CongestionForecaster.__new__(CongestionForecaster)
        fc.events_path = Path(tmp.name)
        return fc

    def test_midnight_spanning_active_and_upcoming(self):
        fc = self._make_forecaster([{"title": "Night work", "start": "23:30", "end": "01:00"}])
        self.assertEqual(fc.events_at(datetime(2026, 12, 1, 23, 45)), (1, 1, ("Night work", 0)))
        self.assertEqual(fc.events_at(datetime(2026, 12, 2, 0, 15)), (1, 1, ("Night work", 0)))
        self.assertEqual(fc.events_at(datetime(2026, 12, 1, 23, 10)), (0, 1, ("Night work", 20)))

    def test_upcoming_after_midnight_from_before_midnight(self):
        fc = self._make_forecaster([{"title": "Early convoy", "start": "00:10", "end": "00:40"}])
        self.assertEqual(fc.events_at(datetime(2026, 12, 1, 23, 50)), (0, 1, ("Early convoy", 20)))

    def test_active_event_not_overwritten_by_upcoming(self):
        fc = self._make_forecaster([
            {"title": "Active", "start": "17:00", "end": "18:00"},
            {"title": "Soon", "start": "17:45", "end": "18:30"},
        ])
        self.assertEqual(fc.events_at(datetime(2026, 12, 1, 17, 30)), (1, 1, ("Active", 0)))


class TestEventsAPI(unittest.TestCase):
    def test_stable_ids_and_legacy_backfill(self):
        with tempfile.TemporaryDirectory() as td:
            ev_path = Path(td) / "events.json"
            ev_path.write_text(json.dumps([{"title": "Legacy", "start": "10:00", "end": "11:00"}]), encoding="utf-8")
            with patch.object(cfg, "EVENTS_FILE", str(ev_path)), \
                 patch.object(main.pipeline, "start"), \
                 patch.object(main.pipeline, "stop"):
                with TestClient(main.app) as client:
                    items = client.get("/api/events").json()
                    self.assertEqual(len(items), 1)
                    legacy_id = items[0]["id"]
                    self.assertTrue(legacy_id)

                    added = client.post("/api/events", json={"title": "Second", "start": "12:00", "end": "13:00"}).json()
                    self.assertEqual(len(added), 2)
                    second_id = added[1]["id"]
                    self.assertNotEqual(legacy_id, second_id)

                    after_del = client.delete(f"/api/events/{legacy_id}").json()
                    self.assertEqual(len(after_del), 1)
                    self.assertEqual(after_del[0]["id"], second_id)

                    self.assertEqual(client.delete(f"/api/events/{legacy_id}").status_code, 404)


class TestPipelineState(unittest.TestCase):
    def test_rain_and_alerts(self):
        p = TrafficPipeline()
        p.set_rain(12.5)
        self.assertEqual(p.get_state()["rain_mm"], 12.5)
        p.add_alert("event", "Test alert")
        self.assertEqual(p.get_alerts()[0]["message"], "Test alert")
        self.assertEqual(p.get_history(), [])


if __name__ == "__main__":
    unittest.main()
