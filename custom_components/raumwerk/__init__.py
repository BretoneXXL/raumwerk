"""Raumwerk: ein Dashboard, das nur zeigt, was bewusst ausgewählt wurde."""

from __future__ import annotations

import asyncio
import hashlib
from pathlib import Path
from typing import Any

from homeassistant.components import frontend, panel_custom, websocket_api
from homeassistant.components.http import StaticPathConfig
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.dispatcher import (
    async_dispatcher_connect,
    async_dispatcher_send,
)
from homeassistant.helpers.storage import Store
from homeassistant.helpers.typing import ConfigType

from .const import (
    DOMAIN,
    OPT_ADMIN_ONLY,
    SIGNAL_CONFIG,
    STATIC_URL,
    STORAGE_KEY,
    STORAGE_VERSION,
    VERSION,
)
from .schema import vol
from .store import merge, normalize, valid

CONFIG_SCHEMA = cv.config_entry_only_config_schema(DOMAIN)
FRONTEND_DIR = Path(__file__).parent / "frontend"
STATIC_DONE = f"{DOMAIN}_static"


class RaumwerkStore:
    """Hält die Auswahl im Speicher und schreibt sie nach .storage."""

    def __init__(self, hass: HomeAssistant) -> None:
        """Speicher anlegen."""
        self._hass = hass
        self._store: Store[dict[str, Any]] = Store(hass, STORAGE_VERSION, STORAGE_KEY)
        self._lock = asyncio.Lock()
        self.data = normalize(None)

    async def async_load(self) -> None:
        """Gespeicherte Auswahl lesen."""
        self.data = normalize(await self._store.async_load())

    async def async_update(self, changes: dict[str, dict[str, Any]]) -> None:
        """Änderungen übernehmen, sichern und allen offenen Bildschirmen melden."""
        async with self._lock:
            data = merge(self.data, changes)
            await self._store.async_save(data)
            self.data = data
        async_dispatcher_send(self._hass, SIGNAL_CONFIG)

    async def async_remove(self) -> None:
        """Datei löschen."""
        await self._store.async_remove()


async def async_setup(hass: HomeAssistant, config: ConfigType) -> bool:
    """Websocket-Befehle einmalig anmelden."""
    websocket_api.async_register_command(hass, ws_subscribe)
    websocket_api.async_register_command(hass, ws_update)
    return True


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Auswahl laden und das Panel in die Seitenleiste hängen."""
    store = RaumwerkStore(hass)
    await store.async_load()
    hass.data[DOMAIN] = store

    # Der Pfad enthält einen Fingerabdruck der Dateien: Nach einem Update lädt
    # jeder Browser sicher den neuen Stand, ohne dass jemand den Cache leert.
    if not (base := hass.data.get(STATIC_DONE)):
        build = await hass.async_add_executor_job(_fingerprint)
        base = f"{STATIC_URL}/{build}"
        await hass.http.async_register_static_paths(
            [StaticPathConfig(base, str(FRONTEND_DIR), cache_headers=True)]
        )
        hass.data[STATIC_DONE] = base

    await panel_custom.async_register_panel(
        hass,
        webcomponent_name="raumwerk-panel",
        frontend_url_path=DOMAIN,
        module_url=f"{base}/raumwerk.js",
        sidebar_title="Raumwerk",
        sidebar_icon="mdi:home-floor-1",
        require_admin=entry.options.get(OPT_ADMIN_ONLY, False),
        config={"version": VERSION},
    )
    entry.async_on_unload(entry.add_update_listener(_reload))
    return True


async def _reload(hass: HomeAssistant, entry: ConfigEntry) -> None:
    """Nach geänderten Optionen neu laden."""
    await hass.config_entries.async_reload(entry.entry_id)


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Panel entfernen; die Auswahl bleibt gespeichert."""
    frontend.async_remove_panel(hass, DOMAIN)
    hass.data.pop(DOMAIN, None)
    return True


async def async_remove_entry(hass: HomeAssistant, entry: ConfigEntry) -> None:
    """Beim Löschen der Integration auch die Auswahl löschen."""
    await RaumwerkStore(hass).async_remove()


def _fingerprint() -> str:
    digest = hashlib.sha256(VERSION.encode())
    for file in sorted(FRONTEND_DIR.glob("*.js")):
        digest.update(file.read_bytes())
    return digest.hexdigest()[:12]


@websocket_api.websocket_command({vol.Required("type"): "raumwerk/subscribe"})
@callback
def ws_subscribe(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Aktuelle Auswahl senden und danach jede Änderung."""

    @callback
    def push() -> None:
        if store := hass.data.get(DOMAIN):
            connection.send_message(websocket_api.event_message(msg["id"], store.data))

    if DOMAIN not in hass.data:
        connection.send_error(msg["id"], "not_ready", "Raumwerk ist nicht geladen")
        return
    connection.subscriptions[msg["id"]] = async_dispatcher_connect(
        hass, SIGNAL_CONFIG, push
    )
    connection.send_result(msg["id"])
    push()


@websocket_api.websocket_command(
    {
        vol.Required("type"): "raumwerk/update",
        vol.Required("changes"): dict,
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_update(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Einzelne Entscheidungen speichern (nur Administratoren)."""
    if not (store := hass.data.get(DOMAIN)):
        connection.send_error(msg["id"], "not_ready", "Raumwerk ist nicht geladen")
        return
    if not valid(msg["changes"]):
        connection.send_error(msg["id"], "invalid_format", "Unbekannter Abschnitt")
        return
    await store.async_update(msg["changes"])
    connection.send_result(msg["id"])
