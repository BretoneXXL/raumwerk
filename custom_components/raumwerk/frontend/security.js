// Sicherheit: Kameras als Standbild oder live, dazu Fenster und Türen, Rollos, Bewegung und Präsenz.
import "./live.js";
import { html, icon, domainOf, dead, num, plural, fmtNum, stateText, stamped, shortName, ago } from "./util.js";
import { shown, openings, isOpen } from "./status.js";
import { iconFor } from "./tiles.js";

const st = (ctx, id) => ctx.hass.states[id];
const cls = (ctx, id) => st(ctx, id)?.attributes.device_class;
const nameOf = (ctx, id) => st(ctx, id)?.attributes.friendly_name || id;
const sensor = (...classes) => (ctx) => shown(ctx, (id) => domainOf(id) === "binary_sensor" && classes.includes(cls(ctx, id)));

/** Alles, was beschattet. Tore stehen bei Fenster und Türen, Fensterantriebe und Lüftungsklappen sind keine Rollos. */
const NO_SHADE = new Set(["garage", "gate", "door", "window", "damper"]);
const shades = (ctx) => shown(ctx, (id) => domainOf(id) === "cover" && !NO_SHADE.has(cls(ctx, id)));
/** Viele Funk-Rollos melden ihren Stand nie. Sie sind deshalb nicht ausgefallen, aber auch nicht „geschlossen“. */
const unsure = (s) => s?.state === "unknown";
function shadeText(hass, s) {
  if (unsure(s)) return "Stand unbekannt";
  const pos = num(s.attributes.current_position);
  return s.state === "open" && pos > 0 && pos < 100 ? `${fmtNum(pos)} % offen` : stateText(hass, s);
}

// Jede Gruppe erscheint nur, wenn es passende Geräte gibt. `quiet`: ein offenes Rollo ist normal und keine Auffälligkeit.
const KINDS = [
  { id: "offen", title: "Fenster und Türen", list: openings, hot: isOpen, count: (n) => (n ? `${n} offen` : "Alles zu"), tone: "warn" },
  {
    id: "rollos", title: "Rollos", list: shades, hot: (s) => s.state !== "closed", quiet: true, tone: "", text: shadeText, lost: (s) => dead(s) && !unsure(s),
    count: (n, list, ctx) => { const u = list.filter((x) => unsure(st(ctx, x.id))).length; return n ? `${n} von ${list.length} offen` : u ? `${u} unbekannt` : list.length === 1 ? "Geschlossen" : "Alle geschlossen"; },
  },
  { id: "bewegung", title: "Bewegung", list: sensor("motion"), hot: (s) => s.state === "on", count: (n) => (n ? `${n} aktiv` : "Alles ruhig"), on: "Bewegung", off: "Ruhig" },
  { id: "praesenz", title: "Präsenz", list: sensor("occupancy", "presence"), hot: (s) => s.state === "on", count: (n) => (n ? `${n} belegt` : "Niemand erkannt"), on: "Anwesend", off: "Frei" },
];

/** Alle Kameras in Home Assistant, ohne die Karten von Saugrobotern. */
function allCameras(ctx) {
  const ent = ctx.hass.entities || {};
  const robots = new Set(Object.values(ent).filter((e) => domainOf(e.entity_id) === "vacuum").map((e) => e.device_id));
  return Object.keys(ctx.hass.states).filter((id) => domainOf(id) === "camera" && !ent[id]?.hidden && !(ent[id]?.device_id && robots.has(ent[id].device_id)))
    .sort((a, b) => nameOf(ctx, a).localeCompare(nameOf(ctx, b), "de"));
}
function roomOf(ctx, id) {
  const e = ctx.hass.entities?.[id];
  return ctx.hass.areas?.[e?.area_id || ctx.hass.devices?.[e?.device_id]?.area_id]?.name || "";
}
/** Eigene Auswahl, sonst die Kameras aus den ausgewählten Räumen. */
export function cameras(ctx) {
  const all = allCameras(ctx);
  const own = ctx.cfg.security.cameras;
  if (own) return all.filter((id) => own.includes(id));
  const inRooms = new Set(shown(ctx, (id) => domainOf(id) === "camera").map((x) => x.id));
  return all.filter((id) => inRooms.has(id));
}
const groups = (ctx) => KINDS.map((k) => {
  const list = k.list(ctx);
  const hot = list.filter((x) => !dead(st(ctx, x.id)) && k.hot(st(ctx, x.id)));
  return { ...k, list, active: hot, lost: list.filter((x) => (k.lost || dead)(st(ctx, x.id))) };
}).filter((g) => g.list.length);

export const securityPossible = (ctx) => allCameras(ctx).length > 0 || groups(ctx).length > 0;
export const securityReady = (ctx) => ctx.cfg.security.show !== false && (cameras(ctx).length > 0 || groups(ctx).length > 0);

/** Kurzfassung für den Reiter. */
export function securityLine(ctx) {
  const g = Object.fromEntries(groups(ctx).map((x) => [x.id, x]));
  const lost = Object.values(g).reduce((n, x) => n + x.lost.length, 0);
  if (g.offen?.active.length) return `${g.offen.active.length} offen`;
  if (lost) return `${lost} nicht erreichbar`;
  if (g.bewegung?.active.length) return "Bewegung";
  if (g.rollos && Object.keys(g).length === 1) return `Rollos: ${g.rollos.count(g.rollos.active.length, g.rollos.list, ctx)}`;
  return Object.keys(g).length ? "Alles ruhig" : plural(cameras(ctx).length, "Kamera", "Kameras");
}

export function securityView(ctx) {
  if (!securityReady(ctx)) {
    const off = ctx.cfg.security.show === false;
    return html`<div class="empty">${icon("mdi:shield-home")}<h1>${off ? "Sicherheit ist ausgeschaltet" : "Noch nichts ausgewählt"}</h1><p>${off ? "Du kannst den Reiter in den Einstellungen wieder einschalten." : "Wähle Kameras, Melder oder Rollos aus, dann erscheinen sie hier."}</p>${ctx.admin ? html`<button class="btn main" data-act="go" data-to="/einstellungen/sicherheit">Zu den Einstellungen</button>` : ""}</div>`;
  }
  // Nicht erreichbare Kameras ans Ende, sonst bleibt die Reihenfolge fest.
  const cams = cameras(ctx).sort((a, b) => dead(st(ctx, a)) - dead(st(ctx, b)));
  const live = ctx.cfg.security.mode === "live";
  const g = groups(ctx);
  const lost = g.reduce((n, x) => n + x.lost.length, 0);
  const sum = !g.length ? plural(cams.length, "Kamera", "Kameras")
    : [...g.filter((x) => x.active.length && !x.quiet).map((x) => `${x.title}: ${x.count(x.active.length)}`), lost && `${plural(lost, "Gerät", "Geräte")} nicht erreichbar`].filter(Boolean).join(", ") || "Keine Auffälligkeiten";
  return html`<header class="head"><div><h1>Sicherheit</h1><p>${sum}</p></div></header>
    ${cams.length ? html`<section class="cams" aria-label="Kameras">${cams.map((id) => camera(ctx, id, live))}</section>` : ""}
    ${g.length ? html`<div class="sec">${g.map((x) => group(ctx, x))}</div>` : ""}`;
}

function camera(ctx, id, live) {
  const s = st(ctx, id);
  const pic = s.attributes.entity_picture;
  const room = roomOf(ctx, id);
  const view = dead(s) ? html`<span class="cam-off">${icon("mdi:cctv-off")}Nicht erreichbar</span>`
    : live ? html`<raumwerk-live camera="${id}"></raumwerk-live>`
    : pic ? html`<img alt="" src="${stamped(ctx.url(pic), ctx.tick)}">` : html`<span class="cam-off">${icon("mdi:cctv-off")}Kein Bild</span>`;
  return html`<button class="camera" data-key="cam-${id}-${live ? "l" : "s"}" data-act="more" data-id="${id}" aria-label="${nameOf(ctx, id)} groß öffnen"><span class="view" data-key="${dead(s) ? "off" : "pic"}">${view}</span><span class="cap"><strong>${nameOf(ctx, id)}</strong>${room ? html`<small>${room}</small>` : ""}</span></button>`;
}

function group(ctx, g) {
  // Auffällige zuerst, dann nicht erreichbare; sonst die letzte Änderung zuerst.
  const rank = (x) => (g.active.includes(x) ? 2 : g.lost.includes(x) ? 1 : 0);
  const at = (x) => new Date(st(ctx, x.id).last_changed || 0).getTime();
  const list = [...g.list].sort((a, b) => rank(b) - rank(a) || at(b) - at(a));
  const ok = g.lost.length ? `${g.lost.length} nicht erreichbar` : g.count(0, g.list, ctx);
  return html`<section class="card" data-key="sec-${g.id}"><header><h2>${g.title}</h2><small class="${g.active.length && (g.tone ?? "act")}">${g.active.length ? g.count(g.active.length, g.list, ctx) : ok}</small></header><ul class="melder">${list.map((x) => {
    const s = st(ctx, x.id);
    const hot = g.active.includes(x);
    const lost = g.lost.includes(x);
    const text = lost ? "Nicht erreichbar" : g.text ? g.text(ctx.hass, s) : g.on ? (hot ? g.on : g.off) : stateText(ctx.hass, s);
    return html`<li data-key="${x.id}"><button class="${hot && (g.tone ?? "act")} ${lost && "lost"}" data-act="more" data-id="${x.id}"><i class="bub">${icon(hot && g.id === "offen" && cls(ctx, x.id) === "window" ? "mdi:window-open-variant" : hot && g.id === "rollos" ? s.attributes.icon || "mdi:window-shutter-open" : g.id === "praesenz" ? s.attributes.icon || "mdi:account" : iconFor(x.id, s))}</i><span><strong>${shortName(nameOf(ctx, x.id), x.room)}</strong><small>${x.room}</small></span><span class="when"><b>${text}</b>${s.last_changed ? html`<small>${ago(s.last_changed).replace("vor ", "seit ")}</small>` : ""}</span></button></li>`;
  })}</ul></section>`;
}

// ---------------------------------------------------------------- Einstellungen

export function securitySettings(ctx) {
  const c = ctx.cfg.security;
  const show = c.show !== false;
  const all = allCameras(ctx);
  const chosen = cameras(ctx);
  const live = c.mode === "live";
  const g = groups(ctx);
  const inWizard = ctx.ui.wizard || !ctx.cfg.meta.setup_done;
  return html`<section class="inbox"><ul class="devs"><li class="dev"><div class="dev-main"><div class="dev-id">${icon("mdi:shield-home")}<span><strong>Reiter Sicherheit anzeigen</strong><small>${!show ? "Ausgeschaltet." : securityReady(ctx) ? "Der Reiter ist sichtbar." : "Der Reiter erscheint, sobald eine Kamera, ein Melder oder ein Rollo ausgewählt ist."}</small></span></div><button class="sw" role="switch" aria-checked="${show ? "true" : "false"}" aria-label="Reiter Sicherheit anzeigen" data-act="sec-show"><i></i></button></div></li></ul></section>
    <section class="inbox"><header><h3>Kameras</h3>${all.length ? html`<small>${chosen.length} von ${all.length} ausgewählt</small>` : ""}</header>${all.length ? html`<ul class="devs"><li class="dev"><div class="dev-main"><div class="dev-id">${icon("mdi:cctv")}<span><strong>Darstellung</strong><small>${live ? "Livevideo, solange die Seite offen ist. Kameras mit Akku entladen sich dadurch schneller." : "Standbilder, alle 5 Sekunden ein neues."}</small></span></div><div class="seg" role="radiogroup" aria-label="Darstellung der Kameras">${[["still", "Standbild"], ["live", "Live"]].map(([v, l]) => html`<button role="radio" aria-checked="${(v === "live") === live ? "true" : "false"}" data-act="sec-mode" data-id="${v}">${l}</button>`)}</div></div></li>
      ${all.map((id) => html`<li class="dev" data-key="sc-${id}"><button class="opt" role="checkbox" aria-checked="${chosen.includes(id) ? "true" : "false"}" data-act="sec-cam" data-id="${id}"><i class="ck">${chosen.includes(id) ? icon("mdi:check") : ""}</i><span><strong>${nameOf(ctx, id)}</strong><small>${roomOf(ctx, id) || "Ohne Raum"}</small></span></button></li>`)}</ul>` : html`<p class="hint">In Home Assistant gibt es noch keine Kamera.</p>`}</section>
    <section class="inbox"><header><h3>Melder und Rollos</h3></header>${g.length ? html`<ul class="sum">${g.map((x) => html`<li><span>${x.title}</span><b>${x.list.length}</b></li>`)}</ul>` : ""}<p class="hint gap">Die Geräte kommen aus deinen ausgewählten Räumen. Eine Gruppe erscheint nur, wenn es passende Geräte dafür gibt.</p>${inWizard ? "" : html`<button class="btn gap" data-act="go" data-to="/einstellungen/geraete">Geräte auswählen</button>`}</section>`;
}
