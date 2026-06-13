import math


def normalize_bearing(bearing):
    return bearing % 360.0


def calculate_intersection(station_list):
    if len(station_list) < 2:
        return None

    s1 = station_list[0]
    s2 = station_list[1]

    lat0 = s1["lat"]
    lon0 = s1["lon"]

    x1, y1 = latlon_to_xy(s1["lat"], s1["lon"], lat0, lon0)
    x2, y2 = latlon_to_xy(s2["lat"], s2["lon"], lat0, lon0)

    d1x, d1y = bearing_to_vector(s1["bearing"])
    d2x, d2y = bearing_to_vector(s2["bearing"])

    det = cross(d1x, d1y, d2x, d2y)

    if abs(det) < 1e-9:
        return {
            "ok": False,
            "reason": "Chiziqlar deyarli parallel"
        }

    qpx = x2 - x1
    qpy = y2 - y1

    t = cross(qpx, qpy, d2x, d2y) / det

    ix = x1 + t * d1x
    iy = y1 + t * d1y

    lat, lon = xy_to_latlon(ix, iy, lat0, lon0)

    return {
        "ok": True,
        "lat": lat,
        "lon": lon,
        "used_stations": [s1["station_id"], s2["station_id"]]
    }


def bearing_to_vector(bearing_deg):
    theta = math.radians(bearing_deg)
    dx = math.sin(theta)
    dy = math.cos(theta)
    return dx, dy


def latlon_to_xy(lat, lon, lat0, lon0):
    r = 6371000.0

    lat_rad = math.radians(lat)
    lon_rad = math.radians(lon)
    lat0_rad = math.radians(lat0)
    lon0_rad = math.radians(lon0)

    x = r * (lon_rad - lon0_rad) * math.cos(lat0_rad)
    y = r * (lat_rad - lat0_rad)

    return x, y


def xy_to_latlon(x, y, lat0, lon0):
    r = 6371000.0

    lat0_rad = math.radians(lat0)
    lon0_rad = math.radians(lon0)

    lat_rad = y / r + lat0_rad
    lon_rad = x / (r * math.cos(lat0_rad)) + lon0_rad

    return math.degrees(lat_rad), math.degrees(lon_rad)


def cross(ax, ay, bx, by):
    return ax * by - ay * bx