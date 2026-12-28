"""Schema-Bibliothek: neuere Home-Assistant-Versionen nutzen probatio, ältere voluptuous."""

try:
    import probatio as vol
except ImportError:
    import voluptuous as vol

__all__ = ["vol"]
