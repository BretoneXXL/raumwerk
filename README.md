# Raumwerk

Ein Home-Assistant-Dashboard, das nur zeigt, was du ausgewählt hast. Etagen, Räume und Geräte kommen aus Home Assistant, die Entscheidung darüber triffst du.

Ab Home Assistant 2024.11. Oberfläche auf Deutsch. Keine externen Dienste.

## Installation

**Mit HACS**

1. HACS → Menü oben rechts → Benutzerdefinierte Repositories.
2. `https://github.com/BretoneXXL/raumwerk` mit dem Typ **Integration** hinzufügen, dann Raumwerk herunterladen.
3. Home Assistant neu starten und unten bei Schritt 3 weitermachen.

**Von Hand**

1. Den Ordner `custom_components/raumwerk` nach `/config/custom_components/raumwerk` kopieren (z. B. mit dem Samba- oder dem Dateieditor-Add-on).
2. Home Assistant neu starten.
3. Einstellungen → Geräte & Dienste → Integration hinzufügen → **Raumwerk**.
4. In der Seitenleiste **Raumwerk** öffnen. Der Assistent startet von selbst.

Voraussetzung: In Home Assistant sind Räume (Bereiche) angelegt, am besten mit Etagen.

## So funktioniert es

**Einrichtung.** Erst Räume wählen, dann Geräte ohne Raum zuordnen, dann Raum für Raum die Geräte. Vorgeschlagen ist, was sich bedienen lässt oder das Raumklima misst. Über „Funktionen“ lässt sich je Gerät festlegen, welche Entitäten erscheinen. Jeder Schritt wird sofort gespeichert.

**Haus.** Etagen sind nach Innen- und Außenbereich getrennt, offen ist immer nur eine. Jeder Raum ist ein kleines Fenster, das leuchtet, wenn dort Licht brennt. Welche Etage wohin gehört, legst du in der Einrichtung oder unter Einstellungen → Räume fest; der Vorschlag richtet sich nach den Namen. Räume ohne Etage ordnest du einzeln zu.

**Reiter.** Bei der Einrichtung wählst du, welche Reiter neben „Haus“ erscheinen. Saugroboter, Energie, Sicherheit und Klima gibt es nur, wenn etwas dafür eingerichtet ist: ein ausgewählter Saugroboter, das Energie-Dashboard von Home Assistant oder mindestens ein Leistungssensor, eine Kamera, ein Melder oder ein Rollo, ein Raum mit Temperatur oder Luftfeuchtigkeit. Alle vier lassen sich in den Einstellungen auch ausschalten.

**Statuszeile.** Zwischen Reitern und Inhalt steht auf jeder Seite das Wichtigste aus dem ganzen Haus. Auffälliges ist farbig, ein Tipp zeigt die Einzelheiten.

- Raumwerk schlägt vor, was zu deinen Geräten passt: Rauch, Gas und Wasser, Alarmanlage, offene Fenster, Türen und Tore, Schlösser, Anwesenheit, Temperatur und Heizung, CO₂ (ab 1000 ppm) und schwache Batterien (ab 20 %). Gezählt werden nur ausgewählte Räume und Geräte, außer bei den Batterien.
- **Batterien** sucht Raumwerk in ganz Home Assistant, also auch bei Fernbedienungen und Geräten ohne Raum. Handys, Saugroboter und Hausspeicher sind zunächst nicht dabei. Welche überwacht werden, wählst du unter Einstellungen → Status und Wetter → Batterien.
- Unter Einstellungen → Status und Wetter lässt sich alles entfernen, sortieren und um Licht, Medien, Stromverbrauch, Updates oder jede beliebige Entität ergänzen. Müllabfuhr und Haushaltsgeräte werden dort eigens vorgeschlagen.
- Solange du nichts änderst, wächst der Vorschlag mit deinem Haus mit. Danach gilt deine Liste, bis du den Vorschlag wiederherstellst.

**Anwesenheit.** Unter Einstellungen → Status und Wetter legst du fest, woran Raumwerk erkennt, wer zu Hause ist:

- **Personen:** die Personen aus Home Assistant mit ihrer Ortung (Voreinstellung).
- **Schalter:** Helfer vom Typ „Schalter“, je Person einer. An heißt zu Hause, aus heißt abwesend. Den angezeigten Namen kannst du ändern, umschalten geht direkt in der Statuszeile.

**Wetter.** Neben Uhrzeit und Datum stehen das aktuelle Wetter und Höchst- und Tiefstwert des Tages, ein Tipp öffnet den Bericht für Stunden und Tage. Gibt es mehrere Wetterquellen, wählst du die passende unter Einstellungen → Status und Wetter oder direkt im Bericht. Was die Vorhersage enthält, hängt von der Quelle ab.

**Energie.** Momentanwerte für Haus, Solar, Netz und Speicher, Verlauf (heute, 7 und 30 Tage, auch als Tabelle) und Verbraucher. Verlauf und Summen kommen aus dem Energie-Dashboard von Home Assistant. Leistungssensoren, die dort fehlen, wählst du unter Einstellungen → Energie.

- Vorzeichen wie in Home Assistant: Netz positiv = Bezug, Speicher positiv = Entladen. Für eigene Sensoren lässt es sich umkehren.
- Der Hausverbrauch wird aus Netz, Solar und Speicher berechnet, solange kein eigener Zähler gewählt ist. Fehlt eine Quelle, bleibt der Wert leer.

**Sicherheit.** Kameras, Fenster und Türen (auch Tore), Rollos, Bewegung und Präsenz auf einer Seite, Auffälliges zuerst. Einstellungen → Sicherheit:

- **Darstellung:** Standbilder (alle 5 Sekunden neu, Voreinstellung) oder Livevideo. Livevideo läuft ohne Ton; ein Tipp öffnet die Kamera groß in Home Assistant.
- **Kameras:** vorausgewählt sind die Kameras aus den ausgewählten Räumen, wählbar sind alle.
- **Melder und Rollos** kommen aus den ausgewählten Räumen und Geräten. Eine Gruppe erscheint nur, wenn es passende Geräte dafür gibt. Zu den Rollos zählen auch Jalousien, Vorhänge und Markisen; offene Rollos gelten nicht als Auffälligkeit.
- Livevideo nutzt WebRTC, sonst HLS (wenn der Browser es kann), sonst MJPEG für höchstens drei Kameras zugleich. Geht nichts davon, zeigt die Kachel Standbilder und sagt es. Verbunden sind nur Kameras, die gerade zu sehen sind.

**Klima.** Temperatur und Luftfeuchtigkeit im ganzen Haus und je Raum, mit aktuellem Wert, Einordnung und Verlauf (24 Stunden, 7 und 30 Tage, auch als Tabelle).

- Über den Karten wählst du zwischen dem ganzen Haus und einer einzelnen Etage. Die Wahl gilt für Übersicht, Räume und Tabelle, jedes Gerät merkt sie sich.
- Hat ein Raum eine Heizung oder Klimaanlage, stehen dort auch eingestellte Temperatur und Modus. Ein Tipp öffnet das Thermostat.
- **Schwellenwerte** unter Einstellungen → Klima: je vier Grenzen für Temperatur und Luftfeuchtigkeit. Voreingestellt gilt 19 bis 24 °C als angenehm und 40 bis 60 % als gut. Räume können eigene Werte bekommen, ohne Einordnung bleiben oder ausgeblendet werden.
- Die Übersicht zeigt den mittleren Raum sowie den niedrigsten und höchsten. Räume ohne Einordnung zählen dort nicht mit; Außenbereich und Technikräume sind so voreingestellt.
- Misst ein Raum mehrfach, gilt der Sensor, der dem Bereich in Home Assistant zugeordnet ist, sonst der mittlere Wert. Fehlt ein Sensor, zählt das Thermostat.
- Der Verlauf kommt aus der Langzeitstatistik von Home Assistant. Thermostate und Sensoren ohne Statistik haben nur die aufgezeichneten Zustände, dort reicht er höchstens 7 Tage zurück.

**Neue Geräte.** Was in Home Assistant hinzukommt, bleibt unsichtbar und erscheint unter Einstellungen → Neu entdeckt, mit Zähler am Zahnrad oben rechts. Geräte in abgewählten Räumen melden sich nicht.

**Saugroboter.** Karte (Zoom, Ziehen), Räume, Saugkraft, Optionen, Verschleiß. Automationen, Skripte, Szenen und Roboter-Programme, die den Roboter verwenden, werden gefunden; du wählst aus, welche erscheinen. Fünf Vorlagen legen neue Automationen direkt in Home Assistant an.

**Helfer für den Saugroboter.** Unter Einstellungen → Saugroboter (oder direkt auf der Seite) wählst du je Roboter Schalter-Helfer und Binärsensoren aus, zum Beispiel „Saugen erlaubt“. Sie erscheinen auf der Saugroboter-Seite, Schalter lassen sich dort umlegen. In neuen Automationen dienen sie als Bedingung („Nur wenn“) oder als Auslöser. Von Hand startet der Roboter unabhängig von den Helfern; bestehende Automationen ändert Raumwerk nicht.

- Die Karte braucht eine `image`- oder `camera`-Entität. Liefert eine andere Integration die Karte, lässt sie sich über das Ebenen-Symbol wählen.
- Einzelne Räume reinigen geht mit Robotern, die `vacuum.clean_area` unterstützen und deren Kartenräume in Home Assistant Räumen zugeordnet sind. Für andere Roboter: Skript oder Roboter-Programm in die Automationsliste aufnehmen.

**Rechte.** Auswählen und Anlegen dürfen nur Administratoren, bedienen alle. Unter Geräte & Dienste → Raumwerk → Konfigurieren lässt sich das Panel auf Administratoren beschränken. Raumwerk blendet aus, es sperrt nicht: Ausgeblendete Geräte bleiben in Home Assistant erreichbar.

**Speicherort.** `/config/.storage/raumwerk.config`. Die Raumzuordnung aus dem Assistenten gilt nur in Raumwerk; bekommt das Gerät später in Home Assistant einen Raum, zählt dieser.

## Entwicklung

Kein Build-Schritt. Demo mit simuliertem Haus:

```bash
python3 -m http.server 8765 --bind 127.0.0.1
```

Dann http://localhost:8765/demo/ öffnen (`?dunkel` Dunkelmodus, `?gast` ohne Adminrechte, `?ohneenergie` ohne Energiedaten, `?ohnewetter` ohne Wetterquelle, `?ohnepersonen` ohne Personen).

```bash
python3 -m unittest discover tests
```

| Datei | Aufgabe |
|---|---|
| `__init__.py`, `store.py` | Speicher, Websocket, Panel |
| `frontend/model.js` | Registries → Etagen, Räume, Geräte; erkennt Neues |
| `frontend/raumwerk.js` | Navigation, Aktionen, Hausansicht |
| `frontend/setup.js` | Assistent und Einstellungen |
| `frontend/status.js` | Statuszeile, Vorschläge und ihre Einstellungen |
| `frontend/presence.js` | Anwesenheit über Personen oder Schalter |
| `frontend/weather.js` | Wetter neben der Uhr und Wetterbericht |
| `frontend/security.js`, `live.js` | Sicherheit und ihre Einstellungen, Livevideo |
| `frontend/energy.js` | Energie-Seite und ihre Einstellungen |
| `frontend/vacuum.js` | Saugroboter-Seite, Automationsvorlagen |
| `frontend/tiles.js`, `styles.js`, `util.js` | Kacheln, Gestaltung, Werkzeuge |

Die Idee eines Dashboards aus den Räumen von Home Assistant stammt von [HausPanel](https://github.com/alpacalabs-de/hauspanel) (MIT). Der Code ist eigenständig.

## Lizenz

[MIT](LICENSE). Die Icons in `demo/icons.js` sind [Material Design Icons](https://pictogrammers.com/library/mdi/) (Apache 2.0) und werden nicht mit installiert.
