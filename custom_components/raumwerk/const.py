"""Konstanten für Raumwerk."""

DOMAIN = "raumwerk"
VERSION = "0.6.0"
STATIC_URL = "/raumwerk_static"
STORAGE_KEY = "raumwerk.config"
STORAGE_VERSION = 1
SIGNAL_CONFIG = "raumwerk_config_changed"
OPT_ADMIN_ONLY = "admin_only"

# Abschnitte, die das Panel schreiben darf. Jeder ist ein Wörterbuch.
#   rooms    area_id     -> bool (Raum anzeigen)
#   devices  Geräte-Key  -> {"show": bool, "ent": {entity_id: bool}}
#   place    Geräte-Key  -> area_id (Raum für Geräte, die in HA keinen haben)
#   vac      entity_id   -> {"map": entity_id, "autos": [entity_id], "helpers": [entity_id]};
#            show -> bool (Reiter anzeigen)
#   zones    floor_id oder "area:<area_id>" -> "in" | "out"
#   energy   solar, grid, battery, soc, home -> entity_id; grid_invert, battery_invert,
#            show -> bool; consumers -> [entity_id]
#   head     status -> [Bereich oder "e:<entity_id>"], fehlt = Vorschlag;
#            weather -> entity_id oder "none", fehlt = automatisch;
#            presence -> "helper", fehlt = Personen aus Home Assistant;
#            batteries -> {entity_id: bool}, nur Abweichungen vom Vorschlag;
#            people -> [{"id": entity_id, "name": str}] für presence = "helper"
#   security show -> bool; mode -> "still" | "live"; cameras -> [entity_id], fehlt = aus den Räumen
#   climate  show -> bool; temp, hum -> [zu niedrig, niedrig, hoch, zu hoch], fehlt = Standard;
#            "room:<area_id>" -> {"mode": "general" | "own" | "none" | "hide", "temp": [...], "hum": [...]}
#   meta     z. B. {"setup_done": true}
SECTIONS = ("rooms", "devices", "place", "vac", "zones", "energy", "head", "security", "climate", "meta")
