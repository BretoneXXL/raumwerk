// Simuliertes Home Assistant für die Entwicklung. Nichts hiervon wird installiert.
import ICONS from "./icons.js";

customElements.define("ha-icon", class extends HTMLElement {
  static observedAttributes = ["icon"];
  attributeChangedCallback() {
    this.shadowRoot || this.attachShadow({ mode: "open" });
    const n = this.getAttribute("icon").replace("mdi:", "");
    if (!ICONS[n]) console.warn("Icon fehlt:", n);
    this.shadowRoot.innerHTML = `<svg viewBox="0 0 24 24" style="width:var(--mdc-icon-size,24px);height:var(--mdc-icon-size,24px);fill:currentColor;display:block"><path d="${ICONS[n] || ""}"/></svg>`;
  }
});

const floors = { og: ["Obergeschoss", 1], eg: ["Erdgeschoss", 0], ug: ["Keller", -1], grund: ["Grundstück", 0] };
const areas = {
  wohnen: ["Wohnzimmer", "eg", "mdi:sofa"], kueche: ["Küche", "eg", "mdi:fridge"], flur: ["Flur", "eg", "mdi:door"], bad: ["Gästebad", "eg", "mdi:shower"],
  schlafen: ["Schlafzimmer", "og", "mdi:bed"], kind: ["Kinderzimmer", "og", "mdi:teddy-bear"], buero: ["Arbeitszimmer", "og", "mdi:desk"],
  hobby: ["Hobbyraum", "ug", "mdi:hammer"], technik: ["Technikraum", "ug", "mdi:water-boiler"], garten: ["Garten", "grund", "mdi:tree"], einfahrt: ["Einfahrt", "grund", "mdi:garage"], terrasse: ["Terrasse", "grund", "mdi:flower"], abstell: ["Abstellraum", null, "mdi:door"],
};
const S = { entities: {}, devices: {}, states: {}, areas: {}, floors: {} };
for (const [id, [name, level]] of Object.entries(floors)) S.floors[id] = { floor_id: id, name, level };
for (const [id, [name, floor_id, icon]] of Object.entries(areas)) S.areas[id] = { area_id: id, name, floor_id, icon };
const T = "2026-12-28T07:10:00Z";
function dev(id, name, area, maker, ents, extra = {}) {
  S.devices[id] = { id, name, area_id: area, manufacturer: maker, model: "", ...extra };
  for (const [eid, state, attributes = {}, reg = {}] of ents) {
    S.entities[eid] = { entity_id: eid, device_id: id, area_id: null, platform: "demo", ...reg };
    S.states[eid] = { entity_id: eid, state, attributes: { friendly_name: name, ...attributes }, last_changed: T };
  }
}
const lamp = (id, name, area, pct) => dev(`l_${id}`, name, area, "Hue", [[`light.${id}`, pct ? "on" : "off", { brightness: pct ? Math.round(pct * 2.55) : null, supported_color_modes: ["brightness"] }]]);
const thermo = (id, name, area, now, soll, act) => dev(`t_${id}`, name, area, "tado°", [
  [`climate.${id}`, "heat", { temperature: soll, current_temperature: now, hvac_modes: ["off", "heat", "auto"], hvac_action: act, min_temp: 5, max_temp: 25, target_temp_step: 0.5 }],
  [`sensor.${id}_feuchte`, String(40 + (now % 7) * 2 | 0), { device_class: "humidity", unit_of_measurement: "%", friendly_name: `${name} Luftfeuchte` }],
  [`sensor.${id}_ventil`, "34", { unit_of_measurement: "%", friendly_name: `${name} Ventilöffnung` }],
]);
const shade = (id, name, area, pos, dc = "shutter") => dev(`c_${id}`, name, area, "Shelly", [[`cover.${id}`, pos ? "open" : "closed", { current_position: pos, supported_features: 15, device_class: dc }], [`sensor.${id}_power`, "0", { device_class: "power", unit_of_measurement: "W", friendly_name: `${name} Leistung` }]]);
const contact = (id, name, area, open) => dev(`w_${id}`, name, area, "Aqara", [[`binary_sensor.${id}`, open ? "on" : "off", { device_class: "window" }], [`sensor.${id}_bat`, "88", { device_class: "battery", unit_of_measurement: "%" }, { entity_category: "diagnostic" }]]);
lamp("stehlampe", "Wohnzimmer Stehlampe", "wohnen", 60); lamp("decke", "Wohnzimmer Deckenlicht", "wohnen", 0); thermo("wohnen", "Wohnzimmer Thermostat", "wohnen", 21.3, 21.5, "heating"); shade("wohnen", "Wohnzimmer Rollladen", "wohnen", 70);
contact("terrasse", "Terrassentür", "wohnen", false);
dev("sonos", "Sonos Arc", "wohnen", "Sonos", [["media_player.wohnen", "playing", { media_title: "Morgenlicht", media_artist: "Demo-Ensemble", volume_level: 0.28, supported_features: 63 }], ["number.sonos_bass", "2", { friendly_name: "Sonos Arc Bass" }]]);
dev("plug_tv", "TV-Steckdose", "wohnen", "Shelly", [["switch.tv", "on"], ["sensor.tv_power", "84", { device_class: "power", unit_of_measurement: "W", friendly_name: "TV-Steckdose Leistung" }], ["sensor.tv_energy", "212.4", { device_class: "energy", unit_of_measurement: "kWh", friendly_name: "TV-Steckdose Energie" }]]);
lamp("kueche", "Küche Arbeitsplatte", "kueche", 90); thermo("kueche", "Küche Thermostat", "kueche", 20.6, 20, "idle"); contact("kueche", "Küche Fenster", "kueche", true);
dev("spuel", "Geschirrspüler", "kueche", "Bosch", [["sensor.spueler_status", "Läuft", { friendly_name: "Geschirrspüler Status" }], ["sensor.spueler_rest", "42", { unit_of_measurement: "min", friendly_name: "Geschirrspüler Restzeit" }]]);
lamp("flur", "Flur Licht", "flur", 0); dev("nuki", "Haustür", "flur", "Nuki", [["lock.haustuer", "locked"], ["binary_sensor.haustuer", "off", { device_class: "door", friendly_name: "Haustür Kontakt" }]]);
dev("pir", "Flur Bewegungsmelder", "flur", "Aqara", [["binary_sensor.flur_pir", "on", { device_class: "motion" }], ["sensor.flur_lux", "31", { device_class: "illuminance", unit_of_measurement: "lx", friendly_name: "Flur Helligkeit" }]]);
dev("rauch", "Rauchmelder Flur", "flur", "Hekatron", [["binary_sensor.rauch", "off", { device_class: "smoke" }], ["sensor.rauch_bat", "12", { device_class: "battery", unit_of_measurement: "%", friendly_name: "Rauchmelder Batterie" }, { entity_category: "diagnostic" }]]);
lamp("bad", "Gästebad Spiegel", "bad", 0); thermo("bad", "Gästebad Thermostat", "bad", 19.8, 20, "idle");
lamp("schlafen", "Schlafzimmer Nachttisch", "schlafen", 0); shade("schlafen", "Schlafzimmer Rollladen", "schlafen", 0); thermo("schlafen", "Schlafzimmer Thermostat", "schlafen", 17.9, 17, "idle");
lamp("kind", "Kinderzimmer Mond", "kind", 20); shade("kind", "Kinderzimmer Rollladen", "kind", 0); thermo("kind", "Kinderzimmer Thermostat", "kind", 20.2, 20.5, "heating");
lamp("buero", "Schreibtischlampe", "buero", 0); dev("airq", "Raumluftsensor", "buero", "IKEA", [["sensor.co2", "1180", { device_class: "carbon_dioxide", unit_of_measurement: "ppm", friendly_name: "Raumluftsensor CO₂" }], ["sensor.buero_t", "22.4", { device_class: "temperature", unit_of_measurement: "°C", friendly_name: "Raumluftsensor Temperatur" }]]);
lamp("hobby", "Werkbank", "hobby", 0); dev("heiz", "Wärmepumpe", "technik", "Vaillant", [["water_heater.ww", "eco", { temperature: 50, current_temperature: 48.5 }], ["sensor.vorlauf", "34.1", { device_class: "temperature", unit_of_measurement: "°C", friendly_name: "Wärmepumpe Vorlauf" }]]);
lamp("terrasse", "Terrasse Wandlicht", "terrasse", 45); lamp("abstell", "Abstellraum Licht", "abstell", 0); shade("garage", "Garagentor", "einfahrt", 0, "garage"); lamp("garten", "Gartenlicht", "garten", 0);
// Fernbedienungen: nur Batterie (Diagnose) und Ereignisse, also nichts, was im Raum erscheinen könnte.
const BAT = { device_class: "battery", unit_of_measurement: "%" };
dev("hue_dim", "Hue Dimmschalter", "schlafen", "Signify", [["sensor.dimmer_battery", "9", { ...BAT, friendly_name: "Hue Dimmschalter Batterie" }, { entity_category: "diagnostic" }], ["binary_sensor.dimmer_low", "on", { device_class: "battery", friendly_name: "Hue Dimmschalter Batterie schwach" }, { entity_category: "diagnostic" }]]);
dev("tradfri", "TRÅDFRI Fernbedienung", null, "IKEA", [["sensor.tradfri_battery", "74", { unit_of_measurement: "%", friendly_name: "TRÅDFRI Fernbedienung Batterie" }, { entity_category: "diagnostic" }]]);
dev("styrbar", "STYRBAR Fernbedienung", "wohnen", "IKEA", [["sensor.styrbar_battery", "unknown", { ...BAT, friendly_name: "STYRBAR Fernbedienung Batterie" }, { entity_category: "diagnostic" }]]);
dev("iphone", "iPhone von Demo", null, "Apple", [["sensor.iphone_battery_level", "15", { ...BAT, friendly_name: "iPhone Batterie" }, { platform: "mobile_app" }]]);
dev("tv_box", "Apple TV", null, "Apple", [["media_player.appletv", "idle", { supported_features: 0 }]]); dev("phone", "Telefon von Demo", null, "Apple", [["sensor.phone_ssid", "Heimnetz", { friendly_name: "Telefon SSID" }]]);
dev("wetter", "Wetterdienst", null, "Met", [["sensor.wetter_uv", "1", {}]], { entry_type: "service" });
S.states["input_boolean.urlaub"] = { entity_id: "input_boolean.urlaub", state: "off", attributes: { friendly_name: "Urlaubsmodus" } };

// Klima: Bad zu feucht, Garten draußen, Hobbyraum ohne Statistik und gerade nicht erreichbar.
const klima = (id, name, area, t, h) => dev(`k_${id}`, name, area, "Aqara", [[`sensor.${id}_t`, t, { device_class: "temperature", unit_of_measurement: "°C", friendly_name: `${name} Temperatur` }], [`sensor.${id}_h`, h, { device_class: "humidity", unit_of_measurement: "%", friendly_name: `${name} Feuchte` }]]);
klima("bad_klima", "Gästebad Klimasensor", "bad", "23.6", "74"); klima("garten_klima", "Gartensensor", "garten", "3.2", "86"); klima("hobby_klima", "Hobbyraum Sensor", "hobby", "unavailable", "unavailable"); klima("kind_klima", "Kinderzimmer Sensor", "kind", "20.4", "47");
const HEAT = { hvac_modes: ["off", "heat", "auto"], min_temp: 5, max_temp: 25, target_temp_step: 0.5 };
dev("wohnen2", "Wohnzimmer Fußbodenheizung", "wohnen", "Shelly", [["climate.wohnen2", "auto", { ...HEAT, temperature: 20, current_temperature: 21.1, hvac_action: "idle" }]]);
dev("hobbyheiz", "Hobbyraum Heizlüfter", "hobby", "Eve", [["climate.hobby", "off", { ...HEAT, temperature: 16, hvac_action: "off" }]]);
dev("split", "Arbeitszimmer Klimagerät", "buero", "Daikin", [["climate.split", "heat_cool", { hvac_modes: ["off", "heat", "cool", "heat_cool"], target_temp_low: 20, target_temp_high: 24, temperature: null, hvac_action: "cooling" }]]);
dev("abstellheiz", "Abstellraum Heizkörper", "abstell", "Eve", [["climate.abstell", "heat", { ...HEAT, temperature: 12 }]]);
const NO_STATS = new Set(["sensor.hobby_klima_t", "sensor.hobby_klima_h", "sensor.kind_klima_t"]);
/** Erfundener Tagesgang um den aktuellen Wert; außen und im Bad schwankt es stärker. */
const wobble = (id, now, t) => { const seed = [...id].reduce((a, c) => a + c.charCodeAt(0), 0); const day = (t / 864e5) * 2 * Math.PI; const k = /garten/.test(id) ? 4 : /feuchte|_h$/.test(id) ? 6 : 0.9; const at = (x) => Math.sin(x + seed) + 0.4 * Math.sin(3.3 * x + seed); return now + k * (at(day) - at((Date.now() / 864e5) * 2 * Math.PI)); };
function climateStats(m) {
  const step = { "5minute": 3e5, hour: 36e5, day: 864e5 }[m.period]; const out = {};
  for (const id of m.statistic_ids) { const now = Number(S.states[id]?.state); if (NO_STATS.has(id) || !Number.isFinite(now)) continue; out[id] = []; for (let t = +new Date(m.start_time); t < Date.now() - step; t += step) { if (id === "sensor.garten_klima_t" && Date.now() - t < 9 * 36e5 && Date.now() - t > 6 * 36e5) continue; const v = wobble(id, now, t); const s = m.period === "day" ? 1.4 : 0.1; out[id].push({ start: t, end: t + step, mean: v, min: v - s, max: v + s }); } }
  return out;
}
function history(m) {
  const out = {};
  for (const id of m.entity_ids) { out[id] = []; const s = S.states[id]; for (let t = +new Date(m.start_time); t < Date.now(); t += 24e5) { const off = id.startsWith("sensor.hobby") && Date.now() - t < 2 * 36e5; const now = id.startsWith("climate") ? s.attributes.current_temperature : id.startsWith("sensor.hobby") ? (id.endsWith("_h") ? 55 : 18) : Number(s.state); const v = wobble(id, now, t).toFixed(1); out[id].push(id.startsWith("climate") ? { s: "heat", a: { current_temperature: Number(v) }, lu: t / 1000 } : { s: off ? "unavailable" : v, lu: t / 1000 }); } }
  return out;
}

const P = (id, name, w) => { S.states[`sensor.${id}`] = { entity_id: `sensor.${id}`, state: String(w), attributes: { friendly_name: name, device_class: "power", unit_of_measurement: "W" } }; };
const NO_ENERGY = location.search.includes("ohneenergie");
if (!NO_ENERGY) {
  P("pv_power", "Solaranlage Leistung", 1840); P("netz_power", "Stromzähler Leistung", -420); P("akku_power", "Hausspeicher Leistung", -310);
  P("spuel_power", "Geschirrspüler Leistung", 610); P("server_power", "Netzwerkschrank Leistung", 74); P("wp_power", "Wärmepumpe Leistung", 280); P("trockner_power", "Trockner Leistung", 0);
  S.states["sensor.akku_soc"] = { entity_id: "sensor.akku_soc", state: "68", attributes: { friendly_name: "Hausspeicher Ladestand", device_class: "battery", unit_of_measurement: "%" } };
}
const WX = (id, name, state, temperature, supported_features) => { S.states[`weather.${id}`] = { entity_id: `weather.${id}`, state, attributes: { friendly_name: name, temperature, apparent_temperature: temperature - 3, humidity: 81, wind_speed: 14, wind_speed_unit: "km/h", temperature_unit: "°C", precipitation_unit: "mm", supported_features } }; };
if (!location.search.includes("ohnewetter")) { WX("forecast_home", "Zuhause", "partlycloudy", 4, 3); WX("dwd", "Wetterstation Nord", "rainy", 2, 4); WX("balkon", "Balkonstation", "cloudy", 5, 0); }
function forecast(m) {
  const c = ["partlycloudy", "rainy", "cloudy", "sunny", "snowy", "fog", "pouring", "lightning-rainy"]; const d0 = new Date(); d0.setHours(m.forecast_type === "hourly" ? d0.getHours() + 1 : 6, 0, 0, 0);
  if (m.forecast_type === "hourly") return Array.from({ length: 24 }, (_, i) => ({ datetime: new Date(+d0 + i * 3600e3).toISOString(), condition: c[(i >> 2) % 4], temperature: 4 - i / 4, precipitation_probability: (i * 13) % 70 }));
  if (m.forecast_type === "daily") return Array.from({ length: 7 }, (_, i) => ({ datetime: new Date(+d0 + i * 864e5).toISOString(), condition: c[i], temperature: 6 - i, templow: 1 - i, precipitation_probability: (i * 23) % 90 }));
  return Array.from({ length: 10 }, (_, i) => ({ datetime: new Date(+d0 + i * 432e5).toISOString(), is_daytime: i % 2 === 0, condition: c[(i >> 1) + 1], temperature: i % 2 ? -1 : 3, precipitation: i % 3 }));
}
if (!location.search.includes("ohnepersonen")) for (const [id, name, state] of [["anna", "Anna", "home"], ["ben", "Ben", "home"], ["cleo", "Cleo", "not_home"]]) S.states[`person.${id}`] = { entity_id: `person.${id}`, state, attributes: { friendly_name: name } };
for (const [id, name, state] of [["anna_da", "Anna anwesend", "on"], ["ben_da", "Anwesenheit Ben", "off"], ["oma", "Oma zu Hause", "on"]]) S.states[`input_boolean.${id}`] = { entity_id: `input_boolean.${id}`, state, attributes: { friendly_name: name } };
S.states["sensor.abfuhr"] = { entity_id: "sensor.abfuhr", state: "Morgen Biotonne", attributes: { friendly_name: "Müllabfuhr", icon: "mdi:trash-can-outline" } };
S.states["update.core"] = { entity_id: "update.core", state: "on", attributes: { friendly_name: "Home Assistant Core" } };
// Kameras: a per WebRTC (echte Verbindung im selben Browser), b mit kaputtem HLS und MJPEG, c nur Standbild, d nicht erreichbar.
const shot = (t, c) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360"><path fill="${c}" d="M0 0h640v360H0z"/><path fill="#0004" d="M0 250h640v110H0zM90 130h170v120H90z"/><path fill="#fff5" d="M380 180h140v70H380z"/><text x="620" y="340" text-anchor="end" fill="#fff" font-family="monospace" font-size="20">${t}</text></svg>`)}`;
const cam = (id, name, area, state, types, c) => { dev(`cam_${id}`, name, area, "Reolink", [[`camera.${id}`, state, { entity_picture: shot(name, c), access_token: "demo", demoTypes: types, demoColor: c }]]); };
cam("einfahrt", "Einfahrt Kamera", "einfahrt", "streaming", ["web_rtc", "hls"], "#5f7d8c"); cam("garten", "Garten Kamera", "garten", "idle", ["hls"], "#6c8a5e"); cam("tuer", "Haustür Kamera", "flur", "idle", [], "#8c7a5f"); cam("keller", "Kellerkamera", "technik", "unavailable", [], "#555");
dev("mmwave", "Wohnzimmer Präsenz", "wohnen", "Aqara", [["binary_sensor.wohnen_praesenz", "on", { device_class: "occupancy" }]]); dev("mm2", "Arbeitszimmer Präsenz", "buero", "Aqara", [["binary_sensor.buero_praesenz", "off", { device_class: "presence" }]]); dev("pir2", "Garten Bewegung", "garten", "Hue", [["binary_sensor.garten_pir", "off", { device_class: "motion" }]]);
const peers = (window.demoPeers = new Set());
function rtc(m, cb) {
  const pc = new RTCPeerConnection(); peers.add(pc); const cv = Object.assign(document.createElement("canvas"), { width: 640, height: 360 }); const g = cv.getContext("2d");
  const paint = setInterval(() => { g.fillStyle = "#3d6f8c"; g.fillRect(0, 0, 640, 360); g.fillStyle = "#fff"; g.fillRect((Date.now() / 10) % 640, 160, 60, 40); g.font = "24px monospace"; g.fillText(new Date().toLocaleTimeString("de-DE"), 20, 340); }, 60);
  pc.addTrack(cv.captureStream(15).getVideoTracks()[0]); pc.onicecandidate = (e) => e.candidate && cb({ type: "candidate", candidate: e.candidate.toJSON() }); rtc.pc = pc;
  setTimeout(async () => { cb({ type: "session", session_id: "s1" }); await pc.setRemoteDescription({ type: "offer", sdp: m.offer }); await pc.setLocalDescription(await pc.createAnswer()); cb({ type: "answer", answer: pc.localDescription.sdp }); }, 50);
  return () => { clearInterval(paint); pc.close(); peers.delete(pc); };
}
const PREFS = { energy_sources: [
  { type: "grid", flow_from: [{ stat_energy_from: "sensor.bezug" }], flow_to: [{ stat_energy_to: "sensor.einspeisung" }] },
  { type: "solar", stat_energy_from: "sensor.pv_kwh", stat_rate: "sensor.pv_power" }, { type: "battery", stat_energy_from: "sensor.akku_aus", stat_energy_to: "sensor.akku_ein", stat_soc: "sensor.akku_soc", stat_rate: "sensor.akku_power" }, { type: "water", stat_energy_from: "sensor.wasser" }],
  device_consumption: [{ stat_consumption: "sensor.wp_kwh", stat_rate: "sensor.wp_power", name: "Wärmepumpe" }, { stat_consumption: "sensor.spuel_kwh", stat_rate: "sensor.spuel_power", name: "Geschirrspüler" }, { stat_consumption: "sensor.server_kwh", stat_rate: "sensor.server_power", name: "Netzwerkschrank" }] };
/** Erfundene, aber in sich stimmige Zähler: Solar mittags, Speicher abends, Rest aus dem Netz. */
function stats(m) {
  const out = {}; const step = m.period === "hour" ? 3600e3 : 86400e3; const f = m.period === "hour" ? 1 : 14;
  for (let t = new Date(m.start_time).getTime(), i = 0; t < Date.now(); t += step, i++) {
    const h = m.period === "hour" ? new Date(t).getHours() : 12; const wave = 0.8 + 0.35 * Math.sin(i * 1.7);
    const sun = Math.max(0, Math.sin(((h - 6) / 12) * Math.PI)) * 2.1 * (m.period === "hour" ? 1 : 0.24 * wave); const home = (h > 16 ? 1.3 : h < 6 ? 0.35 : 0.8) * wave;
    const net = home - sun; const bin = net < 0 ? -net * 0.5 : 0; const bout = m.period === "day" ? 0.2 : h > 17 ? Math.min(net, 0.7) : 0;
    const row = { "sensor.pv_kwh": sun, "sensor.akku_ein": bin, "sensor.akku_aus": bout, "sensor.einspeisung": net < 0 ? -net * 0.5 : 0, "sensor.bezug": Math.max(0, net - bout), "sensor.wasser": 0.012, "sensor.wp_kwh": 0.3 * home, "sensor.spuel_kwh": h === 13 || f > 1 ? 0.08 : 0, "sensor.server_kwh": 0.074 };
    for (const id of m.statistic_ids) (out[id] ||= []).push({ start: t, end: t + step, change: (row[id] || 0) * f });
  }
  return out;
}

const plan = (on) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><g stroke="#3d4f56" stroke-width="4"><path fill="#a9cdd3" d="M20 20h200v140H20z"/><path fill="#c9dba9" d="M220 20h160v110H220z"/><path fill="#e5cfa0" d="M20 160h140v120H20z"/><path fill="#d9b9c4" d="M160 160h60v-30h160v150H160z"/></g><path d="M40 40h160v16H40v16h160v16H40v16h160v16H40" fill="none" stroke="#fff" stroke-width="3" opacity="${on ? 1 : 0.35}"/><circle cx="${on ? 48 : 366}" cy="${on ? 121 : 262}" r="9" fill="#15252b"/><rect x="372" y="254" width="8" height="16" fill="#0d5a65"/></svg>`)}`;
dev("robi", "Robi", "flur", "Roborock", [
  ["vacuum.robi", "docked", { supported_features: 4 | 8 | 16 | 32 | 512 | 8192 | 16384, fan_speed: "balanced", fan_speed_list: ["quiet", "balanced", "turbo", "max"] }],
  ["image.robi_karte", T, { entity_picture: plan(false), friendly_name: "Robi Karte EG" }],
  ["select.robi_mop", "mittel", { options: ["aus", "leicht", "mittel", "stark"], friendly_name: "Robi Wischintensität" }, { entity_category: "config" }],
  ["button.robi_kueche", "unknown", { friendly_name: "Robi Programm Nach dem Essen" }],
  ["sensor.robi_bat", "96", { device_class: "battery", unit_of_measurement: "%", friendly_name: "Robi Akku" }, { entity_category: "diagnostic" }],
  ["binary_sensor.robi_tank", "off", { friendly_name: "Robi Wassertank leer" }, { entity_category: "diagnostic" }],
  ["sensor.robi_flaeche", "38", { unit_of_measurement: "m²", friendly_name: "Robi Letzte Fläche" }, { entity_category: "diagnostic" }],
  ["sensor.robi_filter", "7", { unit_of_measurement: "%", friendly_name: "Robi Filter" }, { entity_category: "diagnostic" }],
  ["sensor.robi_buerste", "64", { unit_of_measurement: "%", friendly_name: "Robi Hauptbürste" }, { entity_category: "diagnostic" }],
]);
S.states["input_boolean.saugen"] = { entity_id: "input_boolean.saugen", state: "on", attributes: { friendly_name: "Saugen erlaubt" } };
S.states["binary_sensor.ruhezeit"] = { entity_id: "binary_sensor.ruhezeit", state: "off", attributes: { friendly_name: "Ruhezeit" } };
const auto = (id, name, on = "on") => { S.states[`automation.${id}`] = { entity_id: `automation.${id}`, state: on, attributes: { friendly_name: name, id, last_triggered: new Date(Date.now() - 86400000).toISOString() } }; };
auto("robi_morgens", "Robi werktags um 10"); auto("robi_leer", "Robi: Staubbehälter leeren", "off"); auto("licht_abend", "Abendlicht im Flur"); auto("rollo", "Rollläden bei Sonnenaufgang");
S.states["script.fruehjahrsputz"] = { entity_id: "script.fruehjahrsputz", state: "off", attributes: { friendly_name: "Frühjahrsputz" } };

const WORDS = { on: "An", off: "Aus", heat: "Heizen", auto: "Automatik", idle: "Bereit", heating: "Heizt", cooling: "Kühlt", heat_cool: "Heizen/Kühlen", playing: "Spielt", paused: "Pausiert", locked: "Abgeschlossen", unlocked: "Aufgeschlossen", docked: "In der Station", cleaning: "Reinigt", returning: "Fährt zurück", open: "Offen", closed: "Geschlossen", quiet: "Leise", balanced: "Normal", turbo: "Turbo", max: "Maximal", eco: "Eco", home: "Zu Hause", not_home: "Unterwegs", sunny: "Sonnig", cloudy: "Bewölkt", partlycloudy: "Teilweise bewölkt", rainy: "Regen" };
let cfg = { rooms: {}, devices: {}, place: {}, vac: {}, zones: {}, energy: {}, head: {}, security: {}, climate: {}, meta: {}, ...JSON.parse(sessionStorage.getItem("demo") || "null") };
const subs = new Set();
const calls = (window.demoCalls = []);
const el = document.createElement("raumwerk-panel");
const push = () => { el.hass = { ...hass, states: { ...S.states }, entities: { ...S.entities }, devices: { ...S.devices } }; };
const set = (id, state, attrs = {}) => { const s = S.states[id]; S.states[id] = { ...s, state: state ?? s.state, attributes: { ...s.attributes, ...attrs } }; };
const hass = {
  ...S, user: { is_admin: !location.search.includes("gast") }, themes: { darkMode: location.search.includes("dunkel") }, dockedSidebar: "docked",
  hassUrl: (p) => (p.startsWith("/api/camera_proxy_stream/camera.garten") ? window.demoMjpeg || S.states["camera.garten"].attributes.entity_picture : p),
  formatEntityState: (st, v = st.state) => {
    if (v === "unknown" || v === "unavailable") return v === "unknown" ? "Unbekannt" : "Nicht verfügbar";
    if (st.attributes.device_class === "battery" && st.entity_id.startsWith("binary_sensor")) return v === "on" ? "Schwach" : "Normal";
    if (st.entity_id.startsWith("binary_sensor")) return ["door", "window"].includes(st.attributes.device_class) ? (v === "on" ? "Offen" : "Zu") : v === "on" ? "Erkannt" : "Ruhig";
    const u = st.attributes.unit_of_measurement;
    return WORDS[v] || (u ? `${Number(v).toLocaleString("de-DE")} ${u}` : v);
  },
  formatEntityAttributeValue: (st, a, v) => WORDS[v] || v,
  connection: { subscribeMessage: async (cb, m) => { calls.push(m); if (m.type === "camera/webrtc/offer") return rtc(m, cb); if (m.type === "weather/subscribe_forecast") { setTimeout(() => cb({ type: m.forecast_type, forecast: forecast(m) }), 80); return () => calls.push(["wx-ab", m.entity_id, m.forecast_type]); } subs.add(cb); setTimeout(() => cb(cfg), 50); return () => subs.delete(cb); } },
  callWS: async (m) => {
    calls.push(m);
    if (m.type === "raumwerk/update") {
      cfg = structuredClone(cfg);
      for (const [s, vals] of Object.entries(m.changes)) for (const [k, v] of Object.entries(vals)) if (v === null) delete cfg[s][k]; else cfg[s][k] = v;
      sessionStorage.setItem("demo", JSON.stringify(cfg));
      subs.forEach((f) => f(cfg));
      return null;
    }
    if (m.type === "energy/get_prefs") { if (NO_ENERGY || location.search.includes("nurleistung")) throw { code: "not_found", message: "No prefs" }; return PREFS; }
    if (/^(recorder|history)/.test(m.type) && window.demoKaputt) throw { message: "Demo: keine Aufzeichnung" };
    if (m.type === "history/history_during_period") return history(m);
    if (m.type === "recorder/statistics_during_period") return m.types.includes("mean") ? climateStats(m) : stats(m);
    if (m.type === "camera/capabilities") return { frontend_stream_types: S.states[m.entity_id].attributes.demoTypes };
    if (m.type === "camera/webrtc/get_client_config") return { configuration: {} };
    if (m.type === "camera/webrtc/candidate") { rtc.pc.addIceCandidate(m.candidate).catch(() => {}); return null; }
    if (m.type === "camera/stream") throw { code: "start_stream_failed", message: "Demo ohne HLS" };
    if (m.type === "search/related") return m.item_type === "entity" ? { automation: ["automation.robi_morgens"] } : { automation: ["automation.robi_leer"], script: ["script.fruehjahrsputz"] };
    if (m.type === "config/entity_registry/get") return { options: { vacuum: { area_mapping: { wohnen: ["1"], kueche: ["2"], flur: ["3"], bad: ["4"] } } } };
    throw new Error(`unbekannt: ${m.type}`);
  },
  callApi: async (method, path, body) => { calls.push({ method, path, body }); const id = path.split("/").pop(); setTimeout(() => { auto(id, body.alias); push(); }, 500); return { result: "ok" }; },
  callService: async (d, s, data) => {
    calls.push([d, s, data]);
    await new Promise((r) => setTimeout(r, 120));
    for (const id of [data.entity_id].flat()) {
      if (s === "turn_on") set(id, d === "scene" || d === "script" ? null : "on", d === "light" ? { brightness: Math.round((data.brightness_pct || 80) * 2.55) } : {});
      if (s === "turn_off") set(id, "off");
      if (s === "set_temperature") set(id, null, { temperature: data.temperature });
      if (s === "set_hvac_mode") set(id, data.hvac_mode, { hvac_action: data.hvac_mode === "off" ? "off" : "idle" });
      if (d === "cover") { const p = s === "open_cover" ? 100 : s === "close_cover" ? 0 : data.position ?? S.states[id].attributes.current_position; set(id, p ? "open" : "closed", { current_position: p }); }
      if (s === "lock") set(id, "locked"); if (s === "unlock") set(id, "unlocked");
      if (s === "media_play_pause") set(id, S.states[id].state === "playing" ? "paused" : "playing");
      if (s === "volume_set") set(id, null, { volume_level: data.volume_level });
      if (s === "select_option") set(id, data.option); if (s === "set_fan_speed") set(id, null, { fan_speed: data.fan_speed });
      if (d === "vacuum" && ["start", "clean_area", "pause", "return_to_base"].includes(s)) { const st = { pause: "paused", return_to_base: "docked" }[s] || "cleaning"; set(id, st); set("image.robi_karte", new Date().toISOString(), { entity_picture: plan(st !== "docked") }); }
    }
    push();
  },
};
await import("../custom_components/raumwerk/frontend/raumwerk.js");
customElements.upgrade(el);
const prefix = `${location.pathname}${location.search}#`;
const route = () => { el.route = { prefix, path: decodeURI(location.hash.slice(1)) }; };
window.addEventListener("location-changed", route); window.addEventListener("popstate", route);
const narrow = () => { el.narrow = innerWidth < 760; }; addEventListener("resize", narrow); narrow();
// ?iphone stellt nach, wie Home Assistant auf dem iPhone Platz für Statusleiste und Home-Balken lässt.
const box = document.body.appendChild(document.createElement("div"));
if (location.search.includes("iphone")) { document.documentElement.style.setProperty("--safe-area-inset-bottom", "34px"); box.style.cssText = "box-sizing:border-box;padding:59px 0 34px;background:#333"; }
route(); push(); box.append(el);
let n = 0;
window.demoSet = (id, state, attrs) => { set(id, state, attrs); push(); };
window.demoNew = () => { n++; S.areas.balkon ||= { area_id: "balkon", name: "Balkon", floor_id: "og", icon: "mdi:flower" }; lamp(`neu${n}`, `Neue Lampe ${n}`, "buero", 0); if (n === 1) lamp("balkon", "Balkon Lichterkette", "balkon", 0); if (n === 1) dev("plugx", "Steckdose ohne Raum", null, "Shelly", [["switch.plugx", "off"]]); push(); };
document.getElementById("neu").onclick = window.demoNew;
document.getElementById("reset").onclick = () => { sessionStorage.removeItem("demo"); location.href = location.pathname; };
