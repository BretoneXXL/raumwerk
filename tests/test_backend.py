"""Prüft das Backend mit nachgebauten Home-Assistant-Modulen: python3 -m unittest discover tests

Ersetzt keinen Test in einem echten Home Assistant, deckt aber Speichern,
Zusammenführen, Abo und Fehlerfälle ab.
"""

import asyncio
import importlib
import json
import sys
import types
import unittest
from pathlib import Path
from unittest.mock import AsyncMock, MagicMock

ROOT = Path(__file__).parents[1] / "custom_components"
DISK = {}
LISTENERS = []


class FakeStore:
    def __init__(self, hass, version, key):
        self.key = key

    def __class_getitem__(cls, item):
        return cls

    async def async_load(self):
        return json.loads(DISK[self.key]) if self.key in DISK else None

    async def async_save(self, data):
        DISK[self.key] = json.dumps(data)

    async def async_remove(self):
        DISK.pop(self.key, None)


def connect(hass, signal, cb):
    LISTENERS.append(cb)
    return lambda: LISTENERS.remove(cb)


def install():
    def mod(name, **attrs):
        m = types.ModuleType(name)
        m.__dict__.update(attrs)
        sys.modules[name] = m
        return m

    keep = lambda *a, **k: (lambda f: f)
    ws = MagicMock(websocket_command=keep, require_admin=lambda f: f, async_response=lambda f: f)
    ws.event_message = lambda i, d: {"id": i, "event": d}
    mod("voluptuous", Required=lambda k, **kw: k, Schema=lambda s: s)
    mod("homeassistant")
    mod("homeassistant.components", frontend=MagicMock(), panel_custom=MagicMock(async_register_panel=AsyncMock()), websocket_api=ws)
    mod("homeassistant.components.http", StaticPathConfig=lambda *a, **k: a)
    mod("homeassistant.config_entries", ConfigEntry=object)
    mod("homeassistant.core", HomeAssistant=object, callback=lambda f: f)
    mod("homeassistant.helpers", config_validation=MagicMock())
    mod("homeassistant.helpers.dispatcher", async_dispatcher_connect=connect, async_dispatcher_send=lambda h, s: [cb() for cb in list(LISTENERS)])
    mod("homeassistant.helpers.storage", Store=FakeStore)
    mod("homeassistant.helpers.typing", ConfigType=dict)


install()
sys.path.insert(0, str(ROOT))
rw = importlib.import_module("raumwerk")
store = importlib.import_module("raumwerk.store")


class Backend(unittest.TestCase):
    def setUp(self):
        DISK.clear()
        LISTENERS.clear()
        self.hass = MagicMock(data={})
        self.hass.async_add_executor_job = AsyncMock(side_effect=lambda f, *a: f(*a))
        self.hass.http.async_register_static_paths = AsyncMock()
        self.entry = MagicMock(options={})

    def test_flow(self):
        async def run():
            self.assertTrue(await rw.async_setup_entry(self.hass, self.entry))
            conn = MagicMock(subscriptions={})
            rw.ws_subscribe(self.hass, conn, {"id": 1})
            self.assertEqual(conn.send_message.call_args[0][0]["event"], store.empty())
            await rw.ws_update(self.hass, conn, {"id": 2, "changes": {"rooms": {"a": True, "b": False}}})
            await rw.ws_update(self.hass, conn, {"id": 3, "changes": {"rooms": {"b": None}, "devices": {"d": {"show": True}}}})
            event = conn.send_message.call_args[0][0]["event"]
            self.assertEqual((event["rooms"], event["devices"]), ({"a": True}, {"d": {"show": True}}))
            await rw.ws_update(self.hass, conn, {"id": 4, "changes": {"boese": {}}})
            self.assertEqual(conn.send_error.call_args[0][1], "invalid_format")
            # Neustart: Auswahl bleibt; Löschen der Integration räumt auf.
            await rw.async_unload_entry(self.hass, self.entry)
            await rw.async_setup_entry(self.hass, self.entry)
            self.assertEqual(self.hass.data["raumwerk"].data["rooms"], {"a": True})
            self.assertEqual(self.hass.http.async_register_static_paths.await_count, 1)
            await rw.async_remove_entry(self.hass, self.entry)
            self.assertEqual(DISK, {})
        asyncio.run(run())

    def test_sections_from_older_version(self):
        old = store.normalize({"rooms": {"a": True}, "meta": {"setup_done": True}})
        self.assertEqual((old["zones"], old["energy"], old["head"], old["security"], old["climate"], old["rooms"]), ({}, {}, {}, {}, {}, {"a": True}))
        self.assertTrue(store.valid({"zones": {"eg": "in"}, "vac": {"show": False, "vacuum.robi": {"helpers": ["input_boolean.saugen"]}}, "energy": {"solar": "sensor.pv", "consumers": []}, "climate": {"show": True, "temp": [17, 19, 24, 26], "room:bad": {"mode": "own", "hum": [30, 40, 65, 75]}}, "head": {"status": ["offen"], "weather": "weather.home", "presence": "helper", "people": [{"id": "input_boolean.anna", "name": "Anna"}]}}))

    def test_merge_does_not_touch_original(self):
        old = store.normalize({"rooms": {"a": True}, "unbekannt": 1})
        new = store.merge(old, {"rooms": {"a": False}})
        self.assertEqual((old["rooms"], new["rooms"]), ({"a": True}, {"a": False}))


if __name__ == "__main__":
    unittest.main()
