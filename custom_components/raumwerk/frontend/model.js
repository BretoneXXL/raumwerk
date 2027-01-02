// Übersetzt die Registries von Home Assistant in Etagen, Räume und Geräte
// und vergleicht sie mit den gespeicherten Entscheidungen.
import { domainOf, num, dead } from "./util.js";
import { byHelpers, helperPeople } from "./presence.js";

/** Funktionen, die man bedient. Ein Gerät mit einer davon wird bei der Einrichtung vorgeschlagen. */
const CONTROL = new Set([
  "light", "switch", "fan", "cover", "climate", "humidifier", "water_heater", "media_player", "lock", "vacuum",
  "lawn_mower", "valve", "alarm_control_panel", "camera", "siren", "input_boolean", "scene", "script",
]);
/** Weitere Funktionen: auswählbar, aber zunächst aus. */
const EXTRA = new Set(["sensor", "binary_sensor", "button", "input_button", "select", "input_select", "number", "input_number", "todo", "calendar"]);
const CORE_SENSOR = new Set(["temperature", "humidity", "carbon_dioxide", "pm25", "pm10", "volatile_organic_compounds", "aqi"]);
const CORE_BINARY = new Set(["door", "window", "garage_door", "opening", "motion", "occupancy", "presence", "smoke", "gas", "carbon_monoxide", "moisture"]);

export const NO_FLOOR = "_ohne";
export const NO_FLOOR_OUT = "_aussen";
const OUTDOOR = /\bgarten|vorgarten|hintergarten|grundst(ü|ue)ck|terrasse|balkon|\bhof\b|innenhof|vorhof|einfahrt|carport|au(ß|ss)en|drau(ß|ss)en|pool|garden|terrace|patio|yard|outdoor|outside/i;

/** Innen oder außen: eigene Wahl, sonst Vorschlag nach dem Namen der Etage oder der Mehrheit ihrer Räume. */
export const zoneOf = (cfg, key, name, rooms = []) => cfg.zones[key]
  || (OUTDOOR.test(name) || rooms.filter((r) => OUTDOOR.test(r)).length * 2 > rooms.length ? "out" : "in");
export const OPENING = new Set(["door", "window", "garage_door", "opening"]);

function kindOf(id, st) {
  const d = domainOf(id);
  if (CONTROL.has(d)) return "core";
  if (!EXTRA.has(d)) return null;
  const dc = st.attributes.device_class;
  return (d === "sensor" && CORE_SENSOR.has(dc)) || (d === "binary_sensor" && CORE_BINARY.has(dc)) ? "core" : "extra";
}

export function buildModel(hass, cfg) {
  const entities = hass.entities || {};
  const devices = hass.devices || {};
  const items = new Map();

  const add = (id, reg) => {
    const st = hass.states[id];
    if (!st || reg?.hidden || reg?.entity_category) return;
    const kind = kindOf(id, st);
    if (!kind) return;
    const dev = reg?.device_id ? devices[reg.device_id] : null;
    const ownArea = reg?.area_id && reg.area_id !== dev?.area_id ? reg.area_id : null;
    const haArea = ownArea || dev?.area_id || null;
    if (!haArea) {
      // Ohne Raum: Dienste (Wetter, HACS …) sowie freie Szenen und Skripte sind keine Geräte im Haus.
      if (dev?.entry_type === "service" || (!dev && ["scene", "script", "sensor", "binary_sensor"].includes(domainOf(id)))) return;
    }
    // Ein Mehrkanal-Relais kann in mehreren Räumen wirken: je Raum ein eigener Eintrag.
    const key = dev ? (ownArea ? `${dev.id}@${ownArea}` : dev.id) : id;
    let it = items.get(key);
    if (!it) {
      it = {
        key, haArea, deviceId: dev?.id || null,
        name: dev ? dev.name_by_user || dev.name || "Unbenanntes Gerät" : st.attributes.friendly_name || id,
        maker: dev ? [dev.manufacturer, dev.model].filter(Boolean).join(" ") : "Helfer oder Gruppe",
        entities: [],
      };
      items.set(key, it);
    }
    it.entities.push({ id, core: kind === "core" });
  };
  for (const reg of Object.values(entities)) add(reg.entity_id, reg);
  for (const id of Object.keys(hass.states)) if (!entities[id]) add(id, null);

  const areas = hass.areas || {};
  for (const it of items.values()) {
    const placed = cfg.place[it.key];
    it.area = it.haArea || (areas[placed] ? placed : null);
    if (!areas[it.area]) it.area = null;
    it.entities.sort((a, b) => Number(b.core) - Number(a.core));
    it.suggest = it.entities.some((e) => e.core);
    it.isVacuum = it.entities.some((e) => domainOf(e.id) === "vacuum");
    const saved = cfg.devices[it.key];
    it.known = !!saved;
    it.show = !!saved?.show;
    it.ent = saved?.ent || {};
    it.shown = it.show ? shownEntities(it, it.ent) : [];
  }

  const rooms = new Map();
  for (const a of Object.values(areas)) {
    rooms.set(a.area_id, {
      id: a.area_id, name: a.name, icon: a.icon || "mdi:door", floorId: hass.floors?.[a.floor_id] ? a.floor_id : zoneOf(cfg, `area:${a.area_id}`, a.name) === "out" ? NO_FLOOR_OUT : NO_FLOOR,
      tempId: a.temperature_entity_id, humId: a.humidity_entity_id,
      known: a.area_id in cfg.rooms, on: cfg.rooms[a.area_id] === true, items: [],
    });
  }
  const homeless = [];
  for (const it of items.values()) {
    if (it.area) rooms.get(it.area).items.push(it);
    if (!it.haArea) homeless.push(it);
  }
  const byName = (a, b) => Number(b.suggest) - Number(a.suggest) || a.name.localeCompare(b.name, "de");
  for (const r of rooms.values()) r.items.sort(byName);
  homeless.sort((a, b) => Number(b.isVacuum) - Number(a.isVacuum) || byName(a, b));

  // Oberste Etage zuerst, wie im echten Haus.
  const floors = Object.values(hass.floors || {})
    .map((f) => ({ id: f.floor_id, name: f.name, level: f.level, zone: zoneOf(cfg, f.floor_id, f.name, [...rooms.values()].filter((r) => r.floorId === f.floor_id).map((r) => r.name)) }))
    .sort((a, b) => (b.level ?? -99) - (a.level ?? -99) || a.name.localeCompare(b.name, "de"));
  floors.push({ id: NO_FLOOR, name: floors.some((f) => f.zone === "in") ? "Weitere Räume" : "Räume", level: null, zone: "in" });
  floors.push({ id: NO_FLOOR_OUT, name: floors.some((f) => f.zone === "out") ? "Weitere Außenräume" : "Rund ums Haus", level: null, zone: "out" });
  floors.sort((a, b) => (a.zone === b.zone ? 0 : a.zone === "in" ? -1 : 1));
  for (const f of floors) f.all = [...rooms.values()].filter((r) => r.floorId === f.id);
  for (const f of floors) f.rooms = f.all.filter((r) => r.on);

  const roomOff = (id) => { const r = rooms.get(id); return r.known && !r.on; };
  const newRooms = [...rooms.values()].filter((r) => !r.known);
  // Geräte in bewusst ausgeblendeten Räumen melden sich nicht; wird der Raum eingeschaltet, schon.
  // Schalter, die für eine Person stehen, sind keine Geräte, über die man noch entscheiden müsste.
  const asPerson = new Set(byHelpers(cfg) ? helperPeople(cfg).map((p) => p.id) : []);
  const newItems = [...items.values()].filter((i) => !i.known && !asPerson.has(i.key) && !(i.area && roomOff(i.area))).sort(byName);
  const vacuums = [...items.values()]
    .filter((i) => i.isVacuum && (i.known ? i.show : !!i.area && roomOff(i.area)))
    .flatMap((i) => i.entities.filter((e) => domainOf(e.id) === "vacuum").map((e) => ({ id: e.id, item: i })));
  const goneKeys = Object.keys(cfg.devices).filter((k) => !items.has(k));

  return {
    items, rooms, floors: floors.filter((f) => f.all.length), homeless, newRooms, newItems, vacuums, goneKeys,
    newCount: newItems.length + newRooms.filter((r) => !newItems.some((i) => i.area === r.id)).length,
  };
}

/** Welche Funktionen eines Geräts erscheinen: eigene Wahl vor Vorgabe. Geräte ganz ohne Hauptfunktion zeigen die ersten vier. */
export function shownEntities(it, ent) {
  const hasCore = it.entities.some((e) => e.core);
  return it.entities.filter((e, i) => ent[e.id] ?? (hasCore ? e.core : i < 4)).map((e) => e.id);
}

/** Kurzer Lagebericht eines Raums, nur aus den ausgewählten Geräten. */
export function roomStatus(hass, room) {
  const ids = [...new Set(room.items.flatMap((i) => i.shown))];
  const st = (id) => hass.states[id];
  const climates = ids.filter((id) => domainOf(id) === "climate");
  /** Woher der Wert des Raums kommt: zugeordneter Sensor, sonst der mittlere, sonst das Thermostat. */
  const source = (fixed, cls, attr) => {
    const sensors = ids.filter((id) => domainOf(id) === "sensor" && st(id)?.attributes.device_class === cls);
    const read = (id) => ({ id, value: num(st(id)?.state) });
    const live = sensors.map(read).filter((x) => x.value !== null).sort((a, b) => a.value - b.value);
    const own = st(fixed) ? read(fixed) : null;
    if (own && own.value !== null) return own;
    if (live.length) return live[Math.floor(live.length / 2)];
    const c = climates.map((id) => ({ id, attr, value: num(st(id)?.attributes[attr] ?? null) })).find((x) => x.value !== null);
    return c || own || (sensors[0] ? { id: sensors[0], value: null } : null);
  };
  const tempSrc = source(room.tempId, "temperature", "current_temperature");
  const humSrc = source(room.humId, "humidity", "current_humidity");
  const lights = ids.filter((id) => domainOf(id) === "light" && !dead(st(id)));
  const binary = (set) => ids.filter((id) => domainOf(id) === "binary_sensor" && st(id)?.state === "on" && set.has(st(id).attributes.device_class));
  return {
    ids, lights, climates,
    lit: lights.filter((id) => st(id).state === "on"),
    open: binary(OPENING),
    alarm: binary(new Set(["smoke", "gas", "carbon_monoxide", "moisture"])),
    motion: binary(new Set(["motion", "occupancy", "presence"])).length > 0,
    media: ids.filter((id) => domainOf(id) === "media_player" && st(id)?.state === "playing").length > 0,
    heating: ids.some((id) => st(id)?.attributes.hvac_action === "heating"),
    tempSrc, humSrc, temp: tempSrc?.value ?? null, hum: humSrc?.value ?? null,
  };
}
