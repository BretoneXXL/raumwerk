"""Die Auswahl (Räume, Geräte, Saugroboter), abgelegt in .storage."""

from __future__ import annotations

from typing import Any

from .const import SECTIONS


def empty() -> dict[str, dict[str, Any]]:
    """Eine leere Konfiguration: noch nichts entschieden."""
    return {section: {} for section in SECTIONS}


def normalize(data: Any) -> dict[str, dict[str, Any]]:
    """Gespeicherte Daten auf die erwartete Form bringen."""
    out = empty()
    if isinstance(data, dict):
        for section in SECTIONS:
            if isinstance(data.get(section), dict):
                out[section] = dict(data[section])
    return out


def valid(changes: Any) -> bool:
    """Nur bekannte Abschnitte, jeder ein Wörterbuch mit Text-Schlüsseln."""
    return isinstance(changes, dict) and all(
        section in SECTIONS
        and isinstance(values, dict)
        and all(isinstance(key, str) for key in values)
        for section, values in changes.items()
    )


def merge(
    current: dict[str, dict[str, Any]], changes: dict[str, dict[str, Any]]
) -> dict[str, dict[str, Any]]:
    """Nur die genannten Schlüssel ändern; None löscht einen Schlüssel.

    So überschreiben sich zwei Bildschirme nicht gegenseitig, die gleichzeitig
    verschiedene Räume pflegen.
    """
    out = {section: dict(values) for section, values in current.items()}
    for section, values in changes.items():
        for key, value in values.items():
            if value is None:
                out[section].pop(key, None)
            else:
                out[section][key] = value
    return out
