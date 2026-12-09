import json
import math
import urllib.parse
import urllib.request
from typing import Any

FACTORY_HUB: dict[str, Any] = {
    "name": "NEXUS Manufacturing Hub (Coimbatore)",
    "city": "Coimbatore",
    "lat": 11.0168,
    "lng": 76.9558,
}

CITY_COORDS: dict[str, tuple[float, float, str]] = {
    "chennai": (13.0827, 80.2707, "Chennai, Tamil Nadu, India"),
    "coimbatore": (11.0168, 76.9558, "Coimbatore, Tamil Nadu, India"),
    "bengaluru": (12.9716, 77.5946, "Bengaluru, Karnataka, India"),
    "bangalore": (12.9716, 77.5946, "Bengaluru, Karnataka, India"),
    "madurai": (9.9252, 78.1198, "Madurai, Tamil Nadu, India"),
    "hosur": (12.7409, 77.8253, "Hosur, Tamil Nadu, India"),
    "salem": (11.6643, 78.1460, "Salem, Tamil Nadu, India"),
    "hyderabad": (17.3850, 78.4867, "Hyderabad, Telangana, India"),
    "pune": (18.5204, 73.8567, "Pune, Maharashtra, India"),
    "mumbai": (19.0760, 72.8777, "Mumbai, Maharashtra, India"),
    "delhi": (28.6139, 77.2090, "New Delhi, Delhi, India"),
    "new delhi": (28.6139, 77.2090, "New Delhi, Delhi, India"),
    "kochi": (9.9312, 76.2673, "Kochi, Kerala, India"),
    "trichy": (10.7905, 78.7047, "Tiruchirappalli, Tamil Nadu, India"),
    "tiruchirappalli": (10.7905, 78.7047, "Tiruchirappalli, Tamil Nadu, India"),
    "erode": (11.3410, 77.7172, "Erode, Tamil Nadu, India"),
    "tiruppur": (11.1085, 77.3411, "Tiruppur, Tamil Nadu, India"),
    "vellore": (12.9165, 79.1325, "Vellore, Tamil Nadu, India"),
    "visakhapatnam": (17.6868, 83.2185, "Visakhapatnam, Andhra Pradesh, India"),
    "ahmedabad": (23.0225, 72.5714, "Ahmedabad, Gujarat, India"),
    "kolkata": (22.5726, 88.3639, "Kolkata, West Bengal, India"),
    "thoothukudi": (8.7642, 78.1348, "Thoothukudi, Tamil Nadu, India"),
}


def haversine_road_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Computes realistic highway distance in km from coordinates (haversine * 1.22 road factor)."""
    r_km = 6371.0
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lambda = math.radians(lng2 - lng1)
    a = (
        math.sin(d_phi / 2.0) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(d_lambda / 2.0) ** 2
    )
    c = 2.0 * math.atan2(math.sqrt(a), math.sqrt(1.0 - a))
    return round(r_km * c * 1.22, 1)


def estimate_transit_days(distance_km: float) -> int:
    if distance_km <= 150:
        return 1
    if distance_km <= 550:
        return 2
    if distance_km <= 1150:
        return 3
    return 4


def resolve_local_place(place_name: str) -> dict[str, Any] | None:
    clean = (place_name or "").strip().lower()
    if not clean:
        return None
    for key, (lat, lng, display) in CITY_COORDS.items():
        if key in clean:
            dist = haversine_road_km(FACTORY_HUB["lat"], FACTORY_HUB["lng"], lat, lng)
            return {
                "name": display.split(",")[0].strip(),
                "display_name": display,
                "lat": lat,
                "lng": lng,
                "distance_km": dist,
                "estimated_transit_days": estimate_transit_days(dist),
                "source": "catalog",
            }
    return None


def geocode_place(query: str, allow_remote: bool = True) -> dict[str, Any] | None:
    """Resolves a place name or address to lat/lng via local catalog or OpenStreetMap Nominatim."""
    clean = (query or "").strip()
    if not clean:
        return None

    local = resolve_local_place(clean)
    if local and len(clean.split()) <= 2 and "," not in clean:
        return local

    if allow_remote:
        try:
            params = urllib.parse.urlencode({"q": clean, "format": "json", "limit": 1})
            url = f"https://nominatim.openstreetmap.org/search?{params}"
            req = urllib.request.Request(
                url,
                headers={"User-Agent": "NexusOpsControlTower/1.0 (https://localhost)"},
            )
            with urllib.request.urlopen(req, timeout=3.5) as resp:
                rows = json.loads(resp.read().decode("utf-8"))
                if rows:
                    top = rows[0]
                    lat = round(float(top["lat"]), 6)
                    lng = round(float(top["lon"]), 6)
                    display = str(top.get("display_name") or clean)
                    short_name = display.split(",")[0].strip() or clean
                    dist = haversine_road_km(FACTORY_HUB["lat"], FACTORY_HUB["lng"], lat, lng)
                    return {
                        "name": short_name,
                        "display_name": display,
                        "lat": lat,
                        "lng": lng,
                        "distance_km": dist,
                        "estimated_transit_days": estimate_transit_days(dist),
                        "source": "nominatim",
                    }
        except Exception:
            pass

    return local


def reverse_geocode(lat: float, lng: float) -> dict[str, Any]:
    """Resolves clicked map coordinates to a readable place name via Nominatim or nearest hub."""
    lat_r = round(float(lat), 6)
    lng_r = round(float(lng), 6)
    dist = haversine_road_km(FACTORY_HUB["lat"], FACTORY_HUB["lng"], lat_r, lng_r)
    transit_days = estimate_transit_days(dist)

    try:
        params = urllib.parse.urlencode(
            {"lat": lat_r, "lon": lng_r, "format": "json", "zoom": 12}
        )
        url = f"https://nominatim.openstreetmap.org/reverse?{params}"
        req = urllib.request.Request(
            url,
            headers={"User-Agent": "NexusOpsControlTower/1.0 (https://localhost)"},
        )
        with urllib.request.urlopen(req, timeout=3.5) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            addr = data.get("address") or {}
            city = (
                addr.get("city")
                or addr.get("town")
                or addr.get("suburb")
                or addr.get("county")
                or addr.get("state_district")
                or addr.get("state")
            )
            state = addr.get("state")
            short_name = (
                f"{city}, {state}" if city and state and city != state else (city or data.get("name"))
            )
            if not short_name:
                short_name = f"Pin ({lat_r:.3f}, {lng_r:.3f})"
            return {
                "name": short_name,
                "display_name": data.get("display_name") or short_name,
                "lat": lat_r,
                "lng": lng_r,
                "distance_km": dist,
                "estimated_transit_days": transit_days,
                "source": "nominatim",
            }
    except Exception:
        pass

    nearest_name = f"Pin ({lat_r:.3f}, {lng_r:.3f})"
    best_km = float("inf")
    for _, (c_lat, c_lng, display) in CITY_COORDS.items():
        d = haversine_road_km(lat_r, lng_r, c_lat, c_lng)
        if d < best_km:
            best_km = d
            if d <= 45:
                nearest_name = f"Near {display.split(',')[0].strip()}"

    return {
        "name": nearest_name,
        "display_name": nearest_name,
        "lat": lat_r,
        "lng": lng_r,
        "distance_km": dist,
        "estimated_transit_days": transit_days,
        "source": "fallback",
    }
