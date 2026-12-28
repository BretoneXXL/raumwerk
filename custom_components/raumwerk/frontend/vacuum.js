// Die Saugroboter-Seite: Karte, Räume, Steuerung und die ausgewählten Automationen.
import { html, icon, domainOf, num, dead, stateText, attrText, shortName, fmtNum, ago, plural, stamped } from "./util.js";
import { iconFor } from "./tiles.js";

const F = { PAUSE: 4, STOP: 8, HOME: 16, FAN: 32, LOCATE: 512, START: 8192, AREA: 16384 };
const RUNNABLE = new Set(["automation", "script", "scene", "button", "input_button"]);
const has = (st, bit) => !!((st?.attributes.supported_features || 0) & bit);

const deviceEntities = (hass, dev, domain) => (dev ? Object.values(hass.entities || {}).filter((e) => e.device_id === dev && domainOf(e.entity_id) === domain && hass.states[e.entity_id]).map((e) => e.entity_id) : []);
const settings = (ctx, id) => ctx.cfg.vac[id] || {};

/** Karte: selbst gewählt, sonst Bild oder Kamera desselben Geräts. */
export function mapOf(ctx, id, dev) {
  const own = settings(ctx, id).map;
  if (own && ctx.hass.states[own]) return own;
  const all = [...deviceEntities(ctx.hass, dev, "image"), ...deviceEntities(ctx.hass, dev, "camera")];
  return all.find((m) => !dead(ctx.hass.states[m])) || all[0] || null;
}

/** Einmal je Roboter: zugeordnete Räume und alles, was den Roboter in Automationen benutzt. */
export async function loadVacuum(ctx, id, dev) {
  const { hass } = ctx;
  const info = { areas: [], related: [] };
  const search = (type, item) => hass.callWS({ type: "search/related", item_type: type, item_id: item }).catch(() => ({}));
  const [entry, a, b] = await Promise.all([
    has(hass.states[id], F.AREA) ? hass.callWS({ type: "config/entity_registry/get", entity_id: id }).catch(() => null) : null,
    search("entity", id), dev ? search("device", dev) : {},
  ]);
  const map = entry?.options?.vacuum?.area_mapping || {};
  info.areas = Object.keys(map).filter((k) => map[k]?.length && hass.areas[k]);
  info.related = [...new Set([a, b].flatMap((r) => ["automation", "script", "scene"].flatMap((k) => r[k] || [])))];
  return info;
}

/** Ohne eigene Auswahl erscheinen alle Automationen, die den Roboter verwenden. */
export const chosenAutos = (ctx, id, info) => (settings(ctx, id).autos || info?.related || []).filter((a) => ctx.hass.states[a]);

export function vacuumView(ctx, id) {
  const { hass, model, ui } = ctx;
  const vac = model.vacuums.find((v) => v.id === id) || model.vacuums[0];
  if (!vac) return html`<div class="empty">${icon("mdi:robot-vacuum")}<h1>Kein Saugroboter ausgewählt</h1><p>Nimm deinen Saugroboter unter Einstellungen → Geräte auf, dann erscheinen hier Karte, Räume und Automationen.</p><button class="btn main" data-act="go" data-to="/einstellungen/geraete">Zu den Geräten</button></div>`;
  const st = hass.states[vac.id];
  const dev = vac.item.deviceId?.split("@")[0];
  const info = ui.vac[vac.id];
  const a = st.attributes;
  const off = dead(st);
  const battId = deviceEntities(hass, dev, "sensor").find((s) => hass.states[s].attributes.device_class === "battery");
  const batt = num(hass.states[battId]?.state) ?? num(a.battery_level);
  const picked = ui.picked.filter((x) => info?.areas.includes(x));
  const running = st.state === "cleaning";
  const paused = st.state === "paused";

  const main = running
    ? (has(st, F.PAUSE) ? ["vac", "pause", "mdi:pause", "Pause"] : ["vac", "stop", "mdi:stop", "Anhalten"])
    : paused ? ["vac", "start", "mdi:play", "Fortsetzen"]
      : picked.length ? ["vac-rooms", "", "mdi:play", `${plural(picked.length, "Raum", "Räume")} reinigen`] : ["vac", "start", "mdi:play", "Alles reinigen"];

  return html`<header class="head"><div><h1>${vac.item.name}</h1><p class="state s-${st.state}">${off ? "Nicht erreichbar" : stateText(hass, st)}${batt !== null ? html`<span>${icon(batt < 20 ? "mdi:battery-alert-variant-outline" : "mdi:battery")}${fmtNum(batt)} %</span>` : ""}</p></div>
      ${model.vacuums.length > 1 ? html`<div class="chips">${model.vacuums.map((v) => html`<button class="chip ${v.id === vac.id && "on"}" data-act="go" data-to="/sauger/${v.id}">${v.item.name}</button>`)}</div>` : ""}</header>
    <div class="vac" data-key="vac-${vac.id}"><div class="vac-left">${mapView(ctx, vac.id, dev, st)}</div>
      <div class="vac-right">
        <section class="card"><div class="drive"><button class="btn main big" data-act="${main[0]}" data-id="${vac.id}" data-svc="${main[1]}" ${off && html`disabled`}>${icon(main[2])}${main[3]}</button>
          ${has(st, F.HOME) && !["docked", "returning"].includes(st.state) ? html`<button class="btn big" data-act="vac" data-id="${vac.id}" data-svc="return_to_base">${icon("mdi:home-import-outline")}Zur Station</button>` : ""}
          ${has(st, F.LOCATE) ? html`<button class="btn big" data-act="vac" data-id="${vac.id}" data-svc="locate">${icon("mdi:map-marker-radius-outline")}Orten</button>` : ""}</div>
          ${roomChooser(ctx, vac.id, st, info, picked, running || paused)}
          ${has(st, F.FAN) && a.fan_speed_list?.length ? html`<h3>Saugkraft</h3><div class="chips">${a.fan_speed_list.map((f) => html`<button class="chip ${f === a.fan_speed && "on"}" data-act="fan-speed" data-id="${vac.id}" data-v="${f}">${attrText(hass, st, "fan_speed", f)}</button>`)}</div>` : ""}
          ${deviceEntities(hass, dev, "select").filter((s) => !dead(hass.states[s])).map((s) => {
            const o = hass.states[s];
            return html`<label class="field" data-key="${s}"><span>${shortName(o.attributes.friendly_name || s, vac.item.name)}</span><select data-change="select" data-id="${s}">${(o.attributes.options || []).map((v) => html`<option value="${v}" ${v === o.state && html`selected`}>${hass.formatEntityState ? hass.formatEntityState(o, v) : v}</option>`)}</select></label>`;
          })}</section>
        ${autoCard(ctx, vac.id, info)}${wear(ctx, vac, dev, battId)}
      </div></div>`;
}

function mapView(ctx, id, dev, st) {
  const map = mapOf(ctx, id, dev);
  const pic = map && ctx.hass.states[map]?.attributes.entity_picture;
  const { z, x, y } = ctx.ui.map;
  const stamp = map && domainOf(map) === "image" ? encodeURIComponent(ctx.hass.states[map].state) : ctx.tick;
  const pick = ctx.admin ? html`<button class="ib" data-act="dialog" data-type="map" data-id="${id}" aria-label="Kartenquelle wählen" title="Kartenquelle wählen">${icon("mdi:layers-outline")}</button>` : "";
  if (!pic) return html`<div class="map none">${icon("mdi:map-search-outline")}<h2>Keine Karte gefunden</h2><p>${map ? "Die Kartenquelle ist gerade nicht erreichbar." : "Dein Roboter liefert Home Assistant kein Kartenbild. Kommt die Karte aus einer anderen Integration, wähle sie hier aus."}</p>${ctx.admin ? html`<button class="btn" data-act="dialog" data-type="map" data-id="${id}">Kartenquelle wählen</button>` : ""}</div>`;
  return html`<div class="map ${st.state === "cleaning" && "live"}" data-map="1"><img alt="Karte von ${id}" draggable="false" style="transform:translate(${x}px,${y}px) scale(${z})" src="${stamped(ctx.url(pic), stamp)}">
    <div class="map-tools"><button class="ib" data-act="zoom" data-d="1.4" aria-label="Vergrößern">${icon("mdi:plus")}</button><button class="ib" data-act="zoom" data-d="0.714" aria-label="Verkleinern">${icon("mdi:minus")}</button><button class="ib" data-act="zoom" data-d="0" aria-label="Ganze Karte" title="Ganze Karte">${icon("mdi:fit-to-page-outline")}</button>${pick}</div></div>`;
}

function roomChooser(ctx, id, st, info, picked, busy) {
  if (!has(st, F.AREA)) return "";
  if (!info) return html`<p class="hint">Räume werden geladen …</p>`;
  if (!info.areas.length) return html`<h3>Räume</h3><p class="hint">Der Roboter kann einzelne Räume reinigen, seine Kartenräume sind aber noch keinem Raum in Home Assistant zugeordnet. Das geht in den Einstellungen der Roboter-Entität.</p><button class="btn" data-act="more" data-id="${id}">Entität öffnen</button>`;
  const areas = info.areas.map((x) => ctx.hass.areas[x]);
  const floors = [...new Set(areas.map((x) => x.floor_id))];
  return html`<h3>Räume${picked.length ? html`<button class="link" data-act="pick-clear">Auswahl aufheben</button>` : ""}</h3>${floors.map((f) => html`${floors.length > 1 ? html`<small class="sub">${ctx.hass.floors?.[f]?.name || "Weitere"}</small>` : ""}<div class="chips">${areas.filter((x) => x.floor_id === f).map((x) => {
    const n = picked.indexOf(x.area_id);
    return html`<button class="chip ${n >= 0 && "on"}" aria-pressed="${n >= 0 ? "true" : "false"}" data-act="pick-area" data-id="${x.area_id}" ${busy && html`disabled`}>${n >= 0 ? html`<b>${n + 1}</b>` : ""}${x.name}</button>`;
  })}</div>`)}${picked.length > 1 ? html`<p class="hint">Gereinigt wird in der gewählten Reihenfolge, sofern der Roboter das unterstützt.</p>` : ""}`;
}

function autoCard(ctx, id, info) {
  const { hass } = ctx;
  const list = chosenAutos(ctx, id, info);
  return html`<section class="card"><header><h2>Automationen</h2>${ctx.admin ? html`<div class="row"><button class="link" data-act="dialog" data-type="autos" data-id="${id}">Auswählen</button><button class="link" data-act="dialog" data-type="new-auto" data-id="${id}">Neu anlegen</button></div>` : ""}</header>
    ${list.length ? html`<ul class="autos">${list.map((x) => {
      const st = hass.states[x];
      const d = domainOf(x);
      const on = st.state === "on";
      const nm = st.attributes.friendly_name || x;
      return html`<li data-key="${x}"><button class="tile-id" data-act="more" data-id="${x}">${icon(iconFor(x, st))}<span><strong>${nm}</strong><small>${d === "automation" ? `${on ? "Aktiv" : "Pausiert"}, zuletzt ${ago(st.attributes.last_triggered)}` : d === "script" ? "Skript" : d === "scene" ? "Szene" : "Programm des Roboters"}</small></span></button>
        ${ctx.ui.armed === x ? html`<button class="txt" data-act="run" data-id="${x}">Jetzt starten</button>` : html`<button class="ib" data-act="arm" data-id="${x}" aria-label="${nm} ausführen (fragt nach)" title="Ausführen">${icon("mdi:play")}</button>`}
        ${d === "automation" ? html`<button class="sw" role="switch" aria-checked="${on ? "true" : "false"}" aria-label="${nm} aktiv" data-act="svc" data-id="${x}" data-svc="${on ? "turn_off" : "turn_on"}"><i></i></button>` : ""}</li>`;
    })}</ul>` : html`<p class="hint">${info ? "Noch keine Automation ausgewählt. Wähle vorhandene aus oder lege eine neue nach Vorlage an." : "Automationen werden gesucht …"}</p>`}</section>`;
}

function wear(ctx, vac, dev, battId) {
  const units = new Set(["%", "h", "min", "s", "m²", "d"]);
  const list = deviceEntities(ctx.hass, dev, "sensor").filter((s) => s !== battId && !dead(ctx.hass.states[s]) && units.has(ctx.hass.states[s].attributes.unit_of_measurement)).slice(0, 12);
  if (!list.length) return "";
  return html`<section class="card"><h2>Werte und Verschleiß</h2><div class="readings">${list.map((s) => {
    const st = ctx.hass.states[s];
    const low = st.attributes.unit_of_measurement === "%" && num(st.state) !== null && num(st.state) < 10;
    return html`<button class="reading ${low && "warn"}" data-key="${s}" data-act="more" data-id="${s}">${icon(iconFor(s, st))}<span>${shortName(st.attributes.friendly_name || s, vac.item.name)}</span><b>${stateText(ctx.hass, st)}</b></button>`;
  })}</div></section>`;
}

// ---------------------------------------------------------------- Dialoge

export function vacuumDialog(ctx, dlg) {
  return { map: mapDialog, autos: autosDialog, "new-auto": newAutoDialog }[dlg.type](ctx, dlg);
}

function mapDialog(ctx, dlg) {
  const { hass } = ctx;
  const vac = ctx.model.vacuums.find((v) => v.id === dlg.id);
  const dev = vac?.item.deviceId;
  const cur = mapOf(ctx, dlg.id, dev);
  const score = (m) => (hass.entities?.[m]?.device_id === dev ? 0 : /map|karte/i.test(m + hass.states[m].attributes.friendly_name) ? 1 : 2);
  const all = Object.keys(hass.states).filter((m) => ["image", "camera"].includes(domainOf(m))).sort((a, b) => score(a) - score(b) || a.localeCompare(b));
  return html`<h2>Kartenquelle</h2><p class="hint">Bild- und Kameraquellen aus Home Assistant, die passendsten zuerst.</p>
    ${all.length ? html`<ul class="opts">${all.map((m) => html`<li><button class="opt" role="radio" aria-checked="${m === cur ? "true" : "false"}" data-act="map-set" data-id="${m}">${icon(domainOf(m) === "image" ? "mdi:image-outline" : "mdi:cctv")}<span><strong>${hass.states[m].attributes.friendly_name || m}</strong><small>${m}</small></span>${m === cur ? icon("mdi:check") : ""}</button></li>`)}</ul>` : html`<p>Es gibt in Home Assistant noch keine Bild- oder Kameraquelle.</p>`}
    <footer><button class="btn" data-act="close">Schließen</button></footer>`;
}

function autosDialog(ctx, dlg) {
  const { hass, ui } = ctx;
  const info = ui.vac[dlg.id];
  const dev = ctx.model.vacuums.find((v) => v.id === dlg.id)?.item.deviceId;
  const buttons = deviceEntities(hass, dev, "button");
  const fits = new Set([...(info?.related || []), ...buttons]);
  const q = dlg.q.trim().toLowerCase();
  const nm = (x) => hass.states[x].attributes.friendly_name || x;
  const all = Object.keys(hass.states).filter((x) => RUNNABLE.has(domainOf(x)) && (fits.has(x) || !["button", "input_button"].includes(domainOf(x))) && (!q || `${nm(x)} ${x}`.toLowerCase().includes(q)))
    .sort((a, b) => nm(a).localeCompare(nm(b), "de"));
  const row = (x) => html`<li data-key="${x}"><button class="opt" role="checkbox" aria-checked="${dlg.sel.includes(x) ? "true" : "false"}" data-act="auto-pick" data-id="${x}"><i class="ck">${dlg.sel.includes(x) ? icon("mdi:check") : ""}</i>${icon(iconFor(x, hass.states[x]))}<span><strong>${nm(x)}</strong><small>${x}</small></span></button></li>`;
  const near = all.filter((x) => fits.has(x));
  const rest = all.filter((x) => !fits.has(x));
  return html`<h2>Automationen auswählen</h2><label class="search">${icon("mdi:magnify")}<input type="search" placeholder="Suchen" value="${dlg.q}" data-input="dialog-q" aria-label="Suchen"></label>
    <div class="scroll">${near.length ? html`<h3>Verwendet diesen Roboter</h3><ul class="opts">${near.map(row)}</ul>` : ""}${rest.length ? html`<h3>Weitere aus Home Assistant</h3><ul class="opts">${rest.slice(0, 80).map(row)}</ul>${rest.length > 80 ? html`<p class="hint">${rest.length - 80} weitere über die Suche.</p>` : ""}` : ""}${!all.length ? html`<p class="hint">Nichts gefunden.</p>` : ""}</div>
    <footer><button class="btn" data-act="close">Abbrechen</button><button class="btn main" data-act="autos-save">${dlg.sel.length} übernehmen</button></footer>`;
}

export const TEMPLATES = {
  plan: ["mdi:calendar-clock", "Nach Zeitplan", "An festen Tagen zur festen Uhrzeit"],
  away: ["mdi:home-export-outline", "Wenn alle weg sind", "Startet, sobald niemand mehr zu Hause ist"],
  back: ["mdi:home-import-outline", "Beim Heimkommen zur Station", "Bricht ab, sobald jemand zurück ist"],
  error: ["mdi:alert-outline", "Störung melden", "Benachrichtigung in Home Assistant, wenn der Roboter feststeckt"],
};
const DAYS = [["mon", "Mo"], ["tue", "Di"], ["wed", "Mi"], ["thu", "Do"], ["fri", "Fr"], ["sat", "Sa"], ["sun", "So"]];

function newAutoDialog(ctx, dlg) {
  const areas = ctx.ui.vac[dlg.id]?.areas || [];
  if (!dlg.kind) return html`<h2>Neue Automation</h2><ul class="opts">${Object.entries(TEMPLATES).map(([k, [ic, t, s]]) => html`<li><button class="opt" data-act="tpl" data-id="${k}">${icon(ic)}<span><strong>${t}</strong><small>${s}</small></span>${icon("mdi:chevron-right")}</button></li>`)}</ul><footer><button class="btn" data-act="close">Abbrechen</button></footer>`;
  const [, title, text] = TEMPLATES[dlg.kind];
  const cleans = dlg.kind === "plan" || dlg.kind === "away";
  return html`<h2>${title}</h2><p class="hint">${text}. Die Automation wird in Home Assistant angelegt und lässt sich dort weiter bearbeiten.</p>
    ${cleans ? html`<h3>Tage</h3><div class="chips">${DAYS.map(([d, l]) => html`<button class="chip ${dlg.days.includes(d) && "on"}" aria-pressed="${dlg.days.includes(d) ? "true" : "false"}" data-act="tpl-day" data-id="${d}">${l}</button>`)}</div>` : ""}
    ${dlg.kind === "plan" ? html`<label class="field"><span>Uhrzeit</span><input type="time" value="${dlg.time}" data-change="tpl-time"></label>` : ""}
    ${dlg.kind === "away" ? html`<label class="field"><span>Frühestens ab</span><input type="time" value="${dlg.from}" data-change="tpl-from"></label><label class="field"><span>Spätestens bis</span><input type="time" value="${dlg.to}" data-change="tpl-to"></label><label class="field"><span>Alle weg seit</span><select data-change="tpl-wait">${[5, 10, 20, 30].map((m) => html`<option value="${m}" ${m === dlg.wait && html`selected`}>${m} Minuten</option>`)}</select></label>` : ""}
    ${cleans && areas.length ? html`<h3>Räume</h3><div class="chips">${areas.map((a) => html`<button class="chip ${dlg.rooms.includes(a) && "on"}" aria-pressed="${dlg.rooms.includes(a) ? "true" : "false"}" data-act="tpl-room" data-id="${a}">${ctx.hass.areas[a].name}</button>`)}</div><p class="hint">Ohne Auswahl reinigt er alles.</p>` : ""}
    <footer><button class="btn" data-act="tpl" data-id="">Zurück</button><button class="btn main" data-act="tpl-save" ${(ctx.ui.busy || (cleans && !dlg.days.length)) && html`disabled`}>Automation anlegen</button></footer>`;
}

/** Vorlage → Automation, wie sie auch der Editor von Home Assistant schreibt. */
export function buildAutomation(dlg, name) {
  const target = { entity_id: dlg.id };
  const clean = dlg.rooms.length ? { action: "vacuum.clean_area", target, data: { cleaning_area_id: dlg.rooms } } : { action: "vacuum.start", target };
  const days = dlg.days.length < 7 ? { weekday: DAYS.map(([d]) => d).filter((d) => dlg.days.includes(d)) } : {};
  const base = { description: "Angelegt mit Raumwerk", mode: "single" };
  if (dlg.kind === "plan") return { ...base, alias: `${name}: Zeitplan ${dlg.time}`, triggers: [{ trigger: "time", at: `${dlg.time}:00` }], conditions: dlg.days.length < 7 ? [{ condition: "time", ...days }] : [], actions: [clean] };
  if (dlg.kind === "away") return { ...base, alias: `${name}: wenn alle weg sind`, triggers: [{ trigger: "numeric_state", entity_id: "zone.home", below: 1, for: { minutes: dlg.wait } }], conditions: [{ condition: "time", after: `${dlg.from}:00`, before: `${dlg.to}:00`, ...days }], actions: [clean] };
  if (dlg.kind === "back") return { ...base, alias: `${name}: beim Heimkommen zur Station`, triggers: [{ trigger: "numeric_state", entity_id: "zone.home", above: 0 }], conditions: [{ condition: "state", entity_id: dlg.id, state: ["cleaning", "paused"] }], actions: [{ action: "vacuum.return_to_base", target }] };
  return { ...base, alias: `${name}: Störung melden`, triggers: [{ trigger: "state", entity_id: dlg.id, to: "error" }], conditions: [], actions: [{ action: "persistent_notification.create", data: { title: name, message: `${name} braucht Hilfe.` } }] };
}
