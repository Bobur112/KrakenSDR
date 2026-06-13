from fastapi import FastAPI, Request
from fastapi.responses import HTMLResponse
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
from pydantic import BaseModel
from typing import Optional
from datetime import datetime

from geo import normalize_bearing, calculate_intersection
from storage import load_station_config, save_station_config


app = FastAPI()

app.mount("/static", StaticFiles(directory="static", follow_symlink=True), name="static")
app.mount("/tiles", StaticFiles(directory="data/tiles"), name="tiles")
templates = Jinja2Templates(directory="templates")


stations_live = {}
station_config = load_station_config()


class BearingData(BaseModel):
    station_id: str
    lat: Optional[float] = None
    lon: Optional[float] = None
    bearing: float
    confidence: Optional[float] = None
    rssi: Optional[float] = None
    frequency: Optional[float] = None
    timestamp_ms: Optional[int] = None


class StationConfig(BaseModel):
    lat: float
    lon: float
    heading: float = 0.0


@app.get("/", response_class=HTMLResponse)
def home(request: Request):
    return templates.TemplateResponse(request=request, name="index.html", context={})


@app.get("/api/config")
def get_config():
    return station_config


@app.post("/api/config/{station_id}")
def set_config(station_id: str, cfg: StationConfig):
    sid = station_id.upper()

    station_config[sid] = {
        "lat": cfg.lat,
        "lon": cfg.lon,
        "heading": cfg.heading
    }

    save_station_config(station_config)

    return {
        "ok": True,
        "station_id": sid,
        "config": station_config[sid]
    }


@app.post("/api/bearing")
def receive_bearing(data: BearingData):
    sid = data.station_id.upper()

    cfg = station_config.get(sid, {})

    lat = cfg.get("lat", data.lat)
    lon = cfg.get("lon", data.lon)
    heading = float(cfg.get("heading", 0.0))

    raw_bearing = float(data.bearing)
    corrected_bearing = normalize_bearing(raw_bearing + heading)

    stations_live[sid] = {
        "station_id": sid,
        "lat": lat,
        "lon": lon,
        "heading": heading,
        "raw_bearing": raw_bearing,
        "bearing": corrected_bearing,
        "confidence": data.confidence,
        "rssi": data.rssi,
        "frequency": data.frequency,
        "timestamp_ms": data.timestamp_ms,
        "server_time": datetime.now().isoformat()
    }

    return {
        "ok": True,
        "received_from": sid,
        "station_count": len(stations_live)
    }


@app.get("/api/stations")
def get_stations():
    station_list = []

    for sid in sorted(stations_live.keys()):
        st = stations_live[sid]

        if st.get("lat") is None or st.get("lon") is None:
            continue

        station_list.append(st)

    return {
        "stations": station_list,
        "intersection": calculate_intersection(station_list)
    }


@app.post("/api/clear")
def clear_stations():
    stations_live.clear()
    return {"ok": True, "message": "Station live data cleared"}