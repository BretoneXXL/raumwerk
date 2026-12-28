"""Konstanten für Raumwerk."""

DOMAIN = "raumwerk"
VERSION = "0.2.0"
STATIC_URL = "/raumwerk_static"
STORAGE_KEY = "raumwerk.config"
STORAGE_VERSION = 1
SIGNAL_CONFIG = "raumwerk_config_changed"
OPT_ADMIN_ONLY = "admin_only"

# Abschnitte, die das Panel schreiben darf. Jeder ist ein Wörterbuch.
#   rooms    area_id     -> bool (Raum anzeigen)
#   devices  Geräte-Key  -> {"show": bool, "ent": {entity_id: bool}}
#   place    Geräte-Key  -> area_id (Raum für Geräte, die in HA keinen haben)
#   vac      entity_id   -> {"map": entity_id, "autos": [entity_id]}
#   zones    floor_id oder "area:<area_id>" -> "in" | "out"
#   energy   solar, grid, battery, soc, home -> entity_id; grid_invert, battery_invert,
#            show -> bool; consumers -> [entity_id]
#   meta     z. B. {"setup_done": true}
SECTIONS = ("rooms", "devices", "place", "vac", "zones", "energy", "meta")
