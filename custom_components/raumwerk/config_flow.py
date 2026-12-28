"""Einrichtung über Einstellungen > Geräte & Dienste."""

from __future__ import annotations

from typing import Any

from homeassistant.config_entries import (
    ConfigEntry,
    ConfigFlow,
    ConfigFlowResult,
    OptionsFlow,
)
from homeassistant.core import callback

from .const import DOMAIN, OPT_ADMIN_ONLY
from .schema import vol


class RaumwerkConfigFlow(ConfigFlow, domain=DOMAIN):
    """Legt den einen Eintrag an; die Geräteauswahl passiert im Panel."""

    VERSION = 1

    async def async_step_user(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Nur bestätigen."""
        if self._async_current_entries():
            return self.async_abort(reason="single_instance_allowed")
        if user_input is not None:
            return self.async_create_entry(title="Raumwerk", data={})
        return self.async_show_form(step_id="user")

    @staticmethod
    @callback
    def async_get_options_flow(config_entry: ConfigEntry) -> OptionsFlow:
        """Optionen anbieten."""
        return RaumwerkOptionsFlow(config_entry.options.get(OPT_ADMIN_ONLY, False))


class RaumwerkOptionsFlow(OptionsFlow):
    """Wer das Panel sieht."""

    def __init__(self, admin_only: bool) -> None:
        """Aktuellen Wert merken."""
        self._admin_only = admin_only

    async def async_step_init(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Einzige Seite."""
        if user_input is not None:
            return self.async_create_entry(data=user_input)
        return self.async_show_form(
            step_id="init",
            data_schema=vol.Schema(
                {vol.Required(OPT_ADMIN_ONLY, default=self._admin_only): bool}
            ),
        )
