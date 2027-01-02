// Statuszeile: das Wichtigste aus dem ganzen Haus auf einen Blick. Bereiche werden aus den
// ausgewählten Räumen und Geräten zusammengefasst; einzelne Entitäten lassen sich ergänzen.
import { html, icon, domainOf, num, dead, plural, fmtNum, stateText } from "./util.js";
import { OPENING, roomStatus } from "./model.js";
import { iconFor } from "./tiles.js";
import { people } from "./presence.js";
import { climateMid } from "./climate.js";
import { live, fmtW, energyReady } from "./energy.js";

const DANGER = { smoke: "Rauch", gas: "Gas", carbon_monoxide: "Kohlenmonoxid", moisture: "Wasser" };
const GATES = new Set(["garage", "gate", "door"]);
const LOW = 20;

const st = (ctx, id) => ctx.hass.states[id];
const cls = (ctx, id) => st(ctx, id)?.attributes.device_class;
const nameOf = (ctx, id) => st(ctx, id)?.attributes.friendly_name || id;
const roomsOf = (ctx) => ctx.model.floors.flatMap((f) => f.rooms.map((r) => ({ ...r, zone: f.zone })));
const uniq = (l) => [...new Set(l)];

/** Alle sichtbaren Funktionen mit ihrem Raum. */
export function shown(ctx, test) {
  const out = new Map();
  for (const room of roomsOf(ctx)) for (const it of room.items) for (const id of it.shown) if (st(ctx, id) && test(id) && !out.has(id)) out.set(id, room.name);
  return [...out].map(([id, room]) => ({ id, room }));
}
const row = (ctx, x, hot) => ({ id: x.id, icon: iconFor(x.id, st(ctx, x.id)), name: nameOf(ctx, x.id), sub: x.room, value: stateText(ctx.hass, st(ctx, x.id)), hot });
/** Auffällige zuerst, dann nicht erreichbare, dann der Rest. */
const rows = (ctx, list, hot) => [...list].sort((a, b) => hot(b) - hot(a) || dead(st(ctx, b.id)) - dead(st(ctx, a.id))).map((x) => row(ctx, x, hot(x)));
const names = (l) => (l.length > 3 ? `${l.slice(0, 2).join(", ")} und ${l.length - 2} weitere` : l.join(", "));
/** „Alles zu“ darf nur dastehen, wenn auch alle Melder antworten. */
const lost = (ctx, list) => list.filter((x) => dead(st(ctx, x.id)));
const calm = (ctx, list, value) => { const l = lost(ctx, list); return l.length ? { value: `${l.length} nicht erreichbar`, detail: names(l.map((x) => deviceName(ctx, x.id))), tone: "warn" } : { value, tone: "ok" }; };

/** Ein Schloss oder Tor gilt nur als zu, wenn es das auch meldet. */
const unlocked = (s) => !dead(s) && s.state !== "locked";
// Batterien werden in ganz Home Assistant gesucht, nicht nur bei ausgewählten Geräten: Eine Fernbedienung
// hat oft nichts, was sich im Raum anzeigen ließe, ihre Batterie wird aber trotzdem leer.
const BATTERY_ID = /(^|[_.])(battery|battery_level|batterie|batteriestand|akku|akkustand)$/;
function allBatteries(ctx) {
  const { hass } = ctx;
  const ent = hass.entities || {};
  return Object.keys(hass.states).filter((id) => {
    if (!["sensor", "binary_sensor"].includes(domainOf(id)) || ent[id]?.hidden) return false;
    // Manche Integrationen vergessen die Geräteklasse; dann zählen Name und Prozentangabe.
    return cls(ctx, id) === "battery" || (domainOf(id) === "sensor" && !cls(ctx, id) && st(ctx, id).attributes.unit_of_measurement === "%" && BATTERY_ID.test(id));
  }).map((id) => {
    const e = ent[id];
    return { id, room: hass.areas?.[e?.area_id || hass.devices?.[e?.device_id]?.area_id]?.name || "" };
  });
}
/** Was ohnehin ständig geladen wird, ist zunächst nicht dabei: Handys, Saugroboter und der Hausspeicher. */
function batteryDefaults(ctx) {
  const ent = ctx.hass.entities || {};
  const robots = new Set(Object.values(ent).filter((e) => domainOf(e.entity_id) === "vacuum" && e.device_id).map((e) => e.device_id));
  const store = new Set([ctx.cfg.energy.soc, ...(ctx.ui.energy.prefs?.soc || [])]);
  return (id) => ent[id]?.platform !== "mobile_app" && !robots.has(ent[id]?.device_id) && !store.has(id);
}
function batteries(ctx) {
  const own = ctx.cfg.head.batteries || {};
  const std = batteryDefaults(ctx);
  const level = (x) => num(st(ctx, x.id).state) ?? 101;
  return allBatteries(ctx).filter((x) => own[x.id] ?? std(x.id)).sort((a, b) => level(a) - level(b) || nameOf(ctx, a.id).localeCompare(nameOf(ctx, b.id), "de"));
}
export const batteryPick = (ctx) => batteries(ctx).map((x) => x.id);
/** Gespeichert werden nur Abweichungen vom Vorschlag. So kommen neue Geräte von selbst dazu. */
export function batteryChanges(ctx, sel) {
  const std = batteryDefaults(ctx);
  const all = allBatteries(ctx);
  // Entscheidungen zu Batterien behalten, die gerade fehlen, etwa weil eine Integration noch lädt.
  const away = Object.entries(ctx.cfg.head.batteries || {}).filter(([id]) => !all.some((x) => x.id === id));
  const diff = [...away, ...all.filter((x) => sel.includes(x.id) !== std(x.id)).map((x) => [x.id, sel.includes(x.id)])];
  return diff.length ? Object.fromEntries(diff) : null;
}

export const openings = (ctx) => shown(ctx, (id) => (domainOf(id) === "binary_sensor" && OPENING.has(cls(ctx, id))) || (domainOf(id) === "cover" && GATES.has(cls(ctx, id))));
export const isOpen = (s) => !dead(s) && (domainOf(s.entity_id) === "cover" ? s.state !== "closed" : s.state === "on");

/**
 * Bereiche der Statuszeile in der Reihenfolge des Vorschlags. `has` sagt, ob es dafür etwas gibt,
 * `get` liefert { value, detail, tone, icon, rows }. tone: ok, warn, bad oder leer (nur Information).
 */
const AREAS = {
  gefahr: {
    label: "Rauch, Gas und Wasser", icon: "mdi:smoke-detector", suggest: true,
    list: (ctx) => shown(ctx, (id) => domainOf(id) === "binary_sensor" && cls(ctx, id) in DANGER),
    get(ctx, list) {
      const hot = list.filter((x) => st(ctx, x.id).state === "on");
      const r = rows(ctx, list, (x) => hot.includes(x));
      return hot.length ? { value: `${uniq(hot.map((x) => DANGER[cls(ctx, x.id)])).join(", ")}!`, detail: names(uniq(hot.map((x) => x.room))), tone: "bad", icon: "mdi:alert", rows: r } : { ...calm(ctx, list, "Kein Alarm"), rows: r };
    },
  },
  alarmanlage: {
    label: "Alarmanlage", icon: "mdi:shield-home", suggest: true,
    list: (ctx) => shown(ctx, (id) => domainOf(id) === "alarm_control_panel"),
    get(ctx, list) {
      const hot = (x) => ["triggered", "pending"].includes(st(ctx, x.id).state);
      const x = list.find(hot) || list[0];
      return { value: dead(st(ctx, x.id)) ? "Nicht erreichbar" : stateText(ctx.hass, st(ctx, x.id)), detail: "Alarmanlage", tone: hot(x) ? "bad" : dead(st(ctx, x.id)) ? "warn" : "", rows: rows(ctx, list, hot) };
    },
  },
  offen: {
    label: "Fenster, Türen und Tore", icon: "mdi:window-closed-variant", suggest: true,
    list: openings,
    get(ctx, list) {
      const hot = list.filter((x) => isOpen(st(ctx, x.id)));
      const r = rows(ctx, list, (x) => hot.includes(x));
      return hot.length ? { value: `${hot.length} offen`, detail: hot.length === 1 ? nameOf(ctx, hot[0].id) : names(uniq(hot.map((x) => x.room))), tone: "warn", icon: "mdi:window-open-variant", rows: r } : { ...calm(ctx, list, "Alles zu"), rows: r };
    },
  },
  schloesser: {
    label: "Schlösser", icon: "mdi:lock", suggest: true,
    list: (ctx) => shown(ctx, (id) => domainOf(id) === "lock"),
    get(ctx, list) {
      const hot = list.filter((x) => unlocked(st(ctx, x.id)));
      const r = rows(ctx, list, (x) => hot.includes(x));
      return hot.length ? { value: hot.length === 1 ? "Nicht abgeschlossen" : `${hot.length} nicht abgeschlossen`, detail: names(hot.map((x) => nameOf(ctx, x.id))), tone: "warn", icon: "mdi:lock-open-variant-outline", rows: r } : { ...calm(ctx, list, "Abgeschlossen"), rows: r };
    },
  },
  personen: {
    label: "Wer ist zu Hause", icon: "mdi:account", suggest: true,
    list: people,
    get(ctx, list) {
      const home = list.filter((p) => p.home);
      const unknown = list.filter((p) => p.home === null).length;
      return {
        value: home.length ? (home.length === 1 ? `${home[0].name} zu Hause` : `${home.length} zu Hause`) : unknown ? "Anwesenheit unklar" : "Niemand zu Hause",
        detail: home.length > 1 ? names(home.map((p) => p.name)) : home.length && unknown ? `${unknown} unbekannt` : "", icon: home.length ? "mdi:account" : "mdi:home-export-outline",
        rows: list.map((p) => ({ id: p.id, icon: "mdi:account", name: p.name, value: p.text, toggle: p.helper && p.home !== null, on: p.home })),
      };
    },
  },
  klima: {
    label: "Temperatur und Heizung", icon: "mdi:thermometer", suggest: true,
    list: (ctx) => roomsOf(ctx).filter((r) => r.zone === "in").map((r) => ({ r, s: roomStatus(ctx.hass, r) })).filter((x) => x.s.temp !== null),
    get(ctx, list) {
      // Mittlerer Raum statt Durchschnitt: Ein heißer Vorlauf im Technikraum verfälscht sonst das Bild.
      // Dieselbe Zahl wie im Reiter Klima; sind dort alle Räume ausgeblendet, zählen die vorhandenen.
      const temps = list.map((x) => x.s.temp).sort((a, b) => a - b);
      const t = climateMid(ctx, "temp") ?? temps[Math.floor((temps.length - 1) / 2)];
      const heat = list.filter((x) => x.s.heating).length;
      return {
        value: `${fmtNum(t, 1)}° innen`, detail: heat ? `${plural(heat, "Raum heizt", "Räume heizen")}` : "",
        rows: list.map(({ r, s }) => ({ to: `/raum/${encodeURIComponent(r.id)}`, icon: r.icon, name: r.name, sub: s.heating ? "heizt" : "", value: `${fmtNum(s.temp, 1)} °C` })),
      };
    },
  },
  luft: {
    label: "Raumluft (CO₂)", icon: "mdi:molecule-co2", suggest: true,
    list: (ctx) => shown(ctx, (id) => domainOf(id) === "sensor" && cls(ctx, id) === "carbon_dioxide"),
    get(ctx, list) {
      // Leitwerte des Umweltbundesamts: ab 1000 ppm lüften, ab 2000 ppm nicht mehr hinnehmbar.
      const v = (x) => num(st(ctx, x.id).state);
      const top = [...list].sort((a, b) => (v(b) ?? -1) - (v(a) ?? -1))[0];
      const r = rows(ctx, list, (x) => v(x) >= 1000);
      if (v(top) === null) return { value: "Raumluft", detail: "nicht erreichbar", tone: "warn", rows: r };
      return v(top) >= 1000 ? { value: `${top.room} lüften`, detail: `${fmtNum(v(top))} ppm CO₂`, tone: v(top) >= 2000 ? "bad" : "warn", rows: r } : { ...calm(ctx, list, "Luft gut"), rows: r };
    },
  },
  batterien: {
    label: "Batterien", icon: "mdi:battery", suggest: true,
    list: batteries,
    get(ctx, list) {
      const low = (x) => (domainOf(x.id) === "binary_sensor" ? st(ctx, x.id).state === "on" : (num(st(ctx, x.id).state) ?? 100) <= LOW);
      const hot = list.filter(low);
      const r = rows(ctx, list, low);
      // Ein Gerät mit Prozentwert und eigener Warnung zählt nur einmal.
      const weak = uniq(hot.map((x) => deviceName(ctx, x.id)));
      if (hot.length) return { value: weak.length === 1 ? "Batterie schwach" : `${weak.length} Batterien schwach`, detail: names(weak), tone: "warn", icon: "mdi:battery-alert-variant-outline", rows: r };
      // Fernbedienungen melden sich nach einem Neustart oft erst beim nächsten Tastendruck: unbekannt ist kein Ausfall.
      const quiet = list.filter((x) => st(ctx, x.id).state === "unknown");
      if (quiet.length === list.length) return { value: "Batteriestand unbekannt", tone: "", rows: r };
      const v = calm(ctx, list.filter((x) => !quiet.includes(x)), "Batterien gut");
      return { ...v, detail: v.detail || (quiet.length ? `${quiet.length} ohne Angabe` : ""), rows: r };
    },
  },
  licht: {
    label: "Eingeschaltete Lichter", icon: "mdi:lightbulb-outline",
    list: (ctx) => shown(ctx, (id) => domainOf(id) === "light"),
    get(ctx, list) {
      const on = list.filter((x) => st(ctx, x.id).state === "on");
      return { value: on.length ? `${plural(on.length, "Licht", "Lichter")} an` : "Alles dunkel", detail: names(uniq(on.map((x) => x.room))), icon: on.length ? "mdi:lightbulb" : null, rows: rows(ctx, list, (x) => on.includes(x)) };
    },
  },
  musik: {
    label: "Laufende Medien", icon: "mdi:speaker",
    list: (ctx) => shown(ctx, (id) => domainOf(id) === "media_player"),
    get(ctx, list) {
      const on = list.filter((x) => st(ctx, x.id).state === "playing");
      return { value: on.length ? "Es läuft etwas" : "Nichts läuft", detail: names(uniq(on.map((x) => x.room))), rows: rows(ctx, list, (x) => on.includes(x)) };
    },
  },
  energie: {
    label: "Stromverbrauch", icon: "mdi:flash", to: "/energie",
    list: (ctx) => { if (!energyReady(ctx)) return []; const l = live(ctx); return l.home !== null || l.solar !== null ? [l] : []; },
    get: (ctx, [l]) => ({ value: l.home !== null ? fmtW(l.home) : `${fmtW(l.solar)} Solar`, detail: l.home !== null && l.solar !== null ? `${fmtW(l.solar)} Solar` : l.home !== null ? "Verbrauch" : "", rows: [] }),
  },
  updates: {
    label: "Verfügbare Updates", icon: "mdi:package-up",
    list: (ctx) => Object.keys(ctx.hass.states).filter((id) => domainOf(id) === "update").map((id) => ({ id })),
    get(ctx, list) {
      const on = list.filter((x) => st(ctx, x.id).state === "on");
      return { value: on.length ? plural(on.length, "Update", "Updates") : "Alles aktuell", tone: on.length ? "" : "ok", rows: on.map((x) => row(ctx, x, true)) };
    },
  },
};

const deviceName = (ctx, id) => { const d = ctx.hass.devices?.[ctx.hass.entities?.[id]?.device_id]; return d?.name_by_user || d?.name || nameOf(ctx, id); };
const PRE = "e:";

/** Ein Eintrag der Statuszeile, null wenn es dafür (gerade) nichts gibt. */
export function entry(ctx, key) {
  if (key.startsWith(PRE)) {
    const id = key.slice(PRE.length);
    const s = st(ctx, id);
    return s ? { key, id, label: nameOf(ctx, id), icon: iconFor(id, s), value: dead(s) ? "Nicht erreichbar" : stateText(ctx.hass, s), detail: nameOf(ctx, id), tone: "" } : null;
  }
  const a = AREAS[key];
  const list = a?.list(ctx) || [];
  if (!list.length) return null;
  const v = a.get(ctx, list);
  return { key, label: a.label, tone: "", detail: "", to: a.to, ...v, icon: v.icon || a.icon };
}

const has = (ctx, key) => AREAS[key].list(ctx).length > 0;
const suggested = (ctx) => Object.keys(AREAS).filter((k) => AREAS[k].suggest && has(ctx, k));
/** Gewählte Schlüssel: eigene Liste, sonst der Vorschlag, der mit dem Haus mitwächst. */
export const statusKeys = (ctx) => ctx.cfg.head.status || suggested(ctx);

/** Entitäten, die sich erfahrungsgemäß lohnen: Müllabfuhr, Haushaltsgeräte, Warnungen. */
const WORTH = /müll|abfall|tonne\b|biotonne|altpapier|gelber sack|waste|garbage|restzeit|remaining|waschmaschine|washer|trockner|dryer|geschirrsp|dishwasher|pollen|unwetter|warnstufe/i;
const NOISE = new Set(["power", "energy", "voltage", "current", "battery", "signal_strength", "power_factor", "frequency"]);
function ideas(ctx) {
  return Object.keys(ctx.hass.states).filter((id) => ["sensor", "binary_sensor", "calendar"].includes(domainOf(id)) && !ctx.hass.entities?.[id]?.entity_category && !ctx.hass.entities?.[id]?.hidden
    && !NOISE.has(cls(ctx, id)) && WORTH.test(`${id} ${nameOf(ctx, id)}`)).slice(0, 8);
}

export function statusLine(ctx) {
  const list = statusKeys(ctx).map((k) => entry(ctx, k)).filter(Boolean);
  if (!list.length) return "";
  return html`<section class="status" aria-label="Status" data-key="status"><ul>${list.map((e) => {
    const act = e.id ? html`data-act="more" data-id="${e.id}"` : e.to ? html`data-act="go" data-to="${e.to}"` : html`data-act="dialog" data-type="status" data-id="${e.key}"`;
    return html`<li class="t-${e.tone || "info"}" data-key="s-${e.key}"><button class="pill" ${act}>${icon(e.icon)}<b>${e.value}</b>${e.detail ? html`<small>${e.detail}</small>` : ""}</button></li>`;
  })}</ul></section>`;
}

export function statusDialog(ctx, dlg) {
  const e = entry(ctx, dlg.id);
  return html`<h2>${e?.label || "Status"}</h2>${e?.rows?.length ? html`<ul class="opts">${e.rows.map((r) => r.toggle ? html`<li class="duo" data-key="${r.id}"><button class="opt" data-act="more" data-id="${r.id}">${icon(r.icon)}<span><strong>${r.name}</strong><small>${r.value}</small></span></button><button class="sw" role="switch" aria-checked="${r.on ? "true" : "false"}" aria-label="${r.name} ist zu Hause" data-act="svc" data-id="${r.id}" data-svc="${r.on ? "turn_off" : "turn_on"}"><i></i></button></li>` : html`<li data-key="${r.id || r.to}"><button class="opt ${r.hot && "hot"}" ${r.to ? html`data-act="go" data-to="${r.to}"` : html`data-act="more" data-id="${r.id}"`}>${icon(r.icon)}<span><strong>${r.name}</strong>${r.sub ? html`<small>${r.sub}</small>` : ""}</span><b>${r.value}</b></button></li>`)}</ul>` : html`<p class="hint">Hier gibt es gerade nichts zu zeigen.</p>`}
    <footer>${ctx.admin && dlg.id === "batterien" ? html`<button class="btn" data-act="dialog" data-type="batteries">Auswählen</button>` : ""}<button class="btn" data-act="close">Schließen</button></footer>`;
}

export function batteryDialog(ctx, dlg) {
  const q = dlg.q.trim().toLowerCase();
  const all = allBatteries(ctx).filter((x) => !q || `${nameOf(ctx, x.id)} ${deviceName(ctx, x.id)} ${x.room} ${x.id}`.toLowerCase().includes(q)).sort((a, b) => nameOf(ctx, a.id).localeCompare(nameOf(ctx, b.id), "de"));
  return html`<h2>Batterien auswählen</h2><p class="hint">Alle Batterien aus Home Assistant. Handys, Saugroboter und Hausspeicher sind zunächst nicht dabei, weil sie regelmäßig geladen werden.</p><label class="search">${icon("mdi:magnify")}<input type="search" placeholder="Suchen" value="${dlg.q}" data-input="dialog-q" aria-label="Suchen"></label>
    <div class="scroll">${all.length ? html`<ul class="opts">${all.map((x) => {
      const on = dlg.sel.includes(x.id);
      return html`<li data-key="${x.id}"><button class="opt" role="checkbox" aria-checked="${on ? "true" : "false"}" data-act="auto-pick" data-id="${x.id}"><i class="ck">${on ? icon("mdi:check") : ""}</i><span><strong>${nameOf(ctx, x.id)}</strong><small>${x.room || "Ohne Raum"}</small></span><b>${stateText(ctx.hass, st(ctx, x.id))}</b></button></li>`;
    })}</ul>` : html`<p class="hint">Nichts gefunden.</p>`}</div>
    <footer><button class="btn" data-act="close">Abbrechen</button><button class="btn main" data-act="batteries-save">${dlg.sel.length} übernehmen</button></footer>`;
}

// ---------------------------------------------------------------- Einstellungen

export function statusSettings(ctx) {
  const { hass, cfg, ui } = ctx;
  const keys = statusKeys(ctx);
  const fits = suggested(ctx);
  const cells = allBatteries(ctx).length;
  const info = (k) => (k.startsWith(PRE) ? { label: nameOf(ctx, k.slice(2)), icon: iconFor(k.slice(2), hass.states[k.slice(2)]) } : AREAS[k]) || { label: k, icon: "mdi:shape-outline" };
  const now = (e) => [e.value, e.detail !== e.label && e.detail].filter(Boolean).join(", ");
  const line = (k, tools, tag) => {
    const e = entry(ctx, k);
    const i = info(k);
    return html`<li class="dev" data-key="st-${k}"><div class="dev-main"><div class="dev-id">${icon(i.icon)}<span><strong>${i.label}${tag ? html`<span class="tag">${tag}</span>` : ""}</strong><small>${e ? `Jetzt: ${now(e)}` : "Zurzeit keine passenden Geräte, wird nicht angezeigt."}</small></span></div>${tools}</div></li>`;
  };
  const add = (k) => html`<button class="btn" data-act="st-add" data-id="${k}" aria-label="${info(k).label} aufnehmen">${icon("mdi:plus")}Aufnehmen</button>`;
  const more = Object.keys(AREAS).filter((k) => !keys.includes(k) && has(ctx, k)).sort((a, b) => fits.includes(b) - fits.includes(a));
  const extra = ideas(ctx).map((id) => PRE + id).filter((k) => !keys.includes(k));
  const q = ui.search.trim().toLowerCase();
  const hits = q.length < 2 ? [] : Object.keys(hass.states).filter((id) => !keys.includes(PRE + id) && !hass.entities?.[id]?.hidden && `${id} ${nameOf(ctx, id)}`.toLowerCase().includes(q)).sort((a, b) => nameOf(ctx, a).localeCompare(nameOf(ctx, b), "de"));
  return html`<section class="inbox" data-key="st-now"><header><h3>In der Statuszeile</h3>${cfg.head.status ? html`<button class="link" data-act="st-reset">Vorschlag wiederherstellen</button>` : html`<small>Vorschlag von Raumwerk</small>`}</header>
      ${keys.length ? html`<ul class="devs">${keys.map((k, i) => line(k, html`<div class="btns"><button class="ib" data-act="st-move" data-id="${k}" data-d="-1" aria-label="${info(k).label} nach vorn" ${!i && html`disabled`}>${icon("mdi:arrow-up")}</button><button class="ib" data-act="st-move" data-id="${k}" data-d="1" aria-label="${info(k).label} nach hinten" ${i === keys.length - 1 && html`disabled`}>${icon("mdi:arrow-down")}</button><button class="ib" data-act="st-del" data-id="${k}" aria-label="${info(k).label} entfernen">${icon("mdi:close")}</button></div>`))}</ul>` : html`<p class="hint">Die Statuszeile ist leer und wird nicht angezeigt.</p>`}</section>
    ${cells ? html`<section class="inbox" data-key="st-bat"><header><h3>Batterien</h3></header><ul class="devs"><li class="dev"><div class="dev-main"><div class="dev-id">${icon("mdi:battery")}<span><strong>Überwachte Batterien</strong><small>${batteries(ctx).length} von ${cells} ausgewählt, neue Geräte kommen von selbst dazu</small></span></div><button class="btn" data-act="dialog" data-type="batteries">Auswählen</button></div></li></ul></section>` : ""}
    ${more.length + extra.length ? html`<section class="inbox" data-key="st-more"><header><h3>Außerdem möglich</h3></header><ul class="devs">${[...more, ...extra].map((k) => line(k, add(k), fits.includes(k) || k.startsWith(PRE) ? "Vorschlag" : ""))}</ul></section>` : ""}
    <section class="inbox" data-key="st-any"><header><h3>Beliebige Entität ergänzen</h3></header><label class="search">${icon("mdi:magnify")}<input type="search" placeholder="Name oder Entitäts-ID" value="${ui.search}" data-input="search" aria-label="Entität suchen"></label>
      ${hits.length ? html`<ul class="devs">${hits.slice(0, 12).map((id) => line(PRE + id, add(PRE + id)))}</ul>${hits.length > 12 ? html`<p class="hint">${hits.length - 12} weitere Treffer. Gib mehr vom Namen ein.</p>` : ""}` : q.length > 1 ? html`<p class="hint">Keine Entität passt zu „${ui.search}“.</p>` : ""}</section>`;
}
