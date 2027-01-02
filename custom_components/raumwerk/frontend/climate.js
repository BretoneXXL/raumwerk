// Klima: Temperatur und Luftfeuchtigkeit im ganzen Haus und je Raum, mit Verlauf und Einordnung.
import { html, icon, num, dead, fmtNum, plural, stateText, attrText, shortName, local } from "./util.js";
import { roomStatus } from "./model.js";

export const KINDS = {
  temp: { title: "Temperatur", unit: "°C", sign: "°", digits: 1, span: 4, range: [0, 40], step: 0.5, std: [17, 19, 24, 26], words: ["Zu kalt", "Kühl", "Angenehm", "Warm", "Zu warm"] },
  hum: { title: "Luftfeuchtigkeit", unit: "%", sign: " %", digits: 0, span: 20, range: [0, 100], step: 1, std: [30, 40, 60, 70], words: ["Zu trocken", "Trocken", "Gut", "Feucht", "Zu feucht"] },
};
const RANGES = { day: "24 Stunden", week: "7 Tage", month: "30 Tage" };
const HOUR = 3600e3;
const WEEK = 7 * 24 * HOUR;
const MODES = { general: "Allgemeine Werte", own: "Eigene Werte", none: "Ohne Einordnung", hide: "Nicht anzeigen" };
/** Hier misst der Fühler oft die Anlage und nicht die Raumluft. */
const MACHINE = /technik|heizung|heizraum|server|sauna/i;

const fmt = (kind, v) => `${fmtNum(v, KINDS[kind].digits)}${KINDS[kind].sign}`;
const srcKey = (s) => (s.attr ? `${s.id}@${s.attr}` : s.id);
const saved = (ctx, room) => ctx.cfg.climate[`room:${room.id}`] || {};
const modeOf = (ctx, room) => saved(ctx, room).mode || (room.zone === "out" || MACHINE.test(room.name) ? "none" : "general");
/** Vier Grenzen: darunter zu niedrig, niedrig, dann der Wohlfühlbereich, hoch, darüber zu hoch. */
const general = (ctx, kind) => ctx.cfg.climate[kind] || KINDS[kind].std;
const limitsOf = (ctx, room, kind) => ({ own: saved(ctx, room)[kind] || general(ctx, kind), general: general(ctx, kind) })[modeOf(ctx, room)] || null;

/** Ordnet einen Wert ein. Ohne Grenzen oder ohne Wert gibt es keine Einordnung. */
export function rate(kind, v, lim) {
  if (v === null || !lim) return null;
  const i = v < lim[0] ? 0 : v < lim[1] ? 1 : v <= lim[2] ? 2 : v <= lim[3] ? 3 : 4;
  return { text: KINDS[kind].words[i], tone: ["bad", "warn", "ok", "warn", "bad"][i], icon: i === 2 ? "mdi:check" : i < 2 ? "mdi:arrow-down" : "mdi:arrow-up" };
}

/** Gewählte Räume, die Temperatur oder Luftfeuchtigkeit messen. */
function measured(ctx) {
  return ctx.model.floors.flatMap((f) => f.rooms.map((r) => {
    const room = { ...r, zone: f.zone };
    const s = roomStatus(ctx.hass, r);
    return { room, s, temp: s.tempSrc, hum: s.humSrc };
  })).filter((x) => x.temp || x.hum || x.s.climates.length);
}
const visible = (ctx) => measured(ctx).filter((x) => modeOf(ctx, x.room) !== "hide");
export const climatePossible = (ctx) => measured(ctx).length > 0;
export const climateOn = (cfg) => cfg.climate.show !== false;
export const climateReady = (ctx) => climateOn(ctx.cfg) && visible(ctx).length > 0;

/** Heizungen und Klimageräte eines Raums: eingestellte Temperatur, Modus und was sie gerade tun. */
function heaters(ctx, x) {
  return x.s.climates.map((id) => {
    const s = ctx.hass.states[id];
    const a = s?.attributes || {};
    const kind = (a.hvac_modes || []).includes("cool") ? "Klimaanlage" : "Heizung";
    const name = x.s.climates.length > 1 ? shortName(a.friendly_name || id, x.room.name) : kind;
    if (dead(s)) return { id, name, mode: "Nicht erreichbar", lost: true, target: "", act: "" };
    const t = num(a.temperature ?? null);
    const lo = num(a.target_temp_low ?? null);
    const hi = num(a.target_temp_high ?? null);
    // Ausgeschaltete Geräte melden oft noch den letzten Sollwert; er gilt dann nicht.
    const target = s.state === "off" ? "" : t !== null ? fmt("temp", t) : lo !== null && hi !== null ? `${fmt("temp", lo)} bis ${fmt("temp", hi)}` : "";
    const act = a.hvac_action && a.hvac_action !== "off" ? attrText(ctx.hass, s, "hvac_action", a.hvac_action) : "";
    return { id, name, mode: stateText(ctx.hass, s), target, act, active: ["heating", "preheating", "cooling"].includes(a.hvac_action) };
  });
}
const heatText = (h) => [h.target, h.mode].filter(Boolean).join(", ");

/** Für die Übersicht zählen eingeordnete Räume. Ein Vorlauffühler im Technikraum verfälscht sie so nicht. */
function overview(ctx, list) {
  const inside = list.filter((x) => x.room.zone === "in");
  const rated = inside.filter((x) => modeOf(ctx, x.room) !== "none");
  return rated.length ? rated : inside.length ? inside : list;
}
/** Mittlerer Raum wie in der Statuszeile, damit beide dieselbe Zahl zeigen. */
const mid = (l) => (l.length ? [...l].sort((a, b) => a - b)[Math.floor((l.length - 1) / 2)] : null);
const values = (list, kind) => list.map((x) => x[kind]?.value ?? null).filter((v) => v !== null);

export const climateMid = (ctx, kind) => mid(values(overview(ctx, visible(ctx)), kind));

export function climateLine(ctx) {
  const out = ["temp", "hum"].map((k) => [k, climateMid(ctx, k)]).filter(([, v]) => v !== null).map(([k, v]) => fmt(k, v));
  return out.join(" · ") || (climateSources(ctx).length ? "Nicht erreichbar" : "Heizung");
}

// ---------------------------------------------------------------- Verlauf

export const climateSources = (ctx) => [...new Map(visible(ctx).flatMap((x) => [x.temp, x.hum]).filter(Boolean).map((s) => [srcKey(s), s])).values()];
export const climateSig = (ctx) => [ctx.ui.climate.range, ...climateSources(ctx).map(srcKey).sort()].join("|");

function makeSlots(range) {
  const now = new Date();
  const out = [];
  if (range === "month") {
    for (let i = 29; i >= 0; i--) out.push(new Date(now.getFullYear(), now.getMonth(), now.getDate() - i).getTime());
    return out;
  }
  const step = range === "day" ? HOUR / 2 : HOUR;
  const n = range === "day" ? 48 : 168;
  // Zur lokalen vollen Stunde ausrichten, auch in Zeitzonen mit halben Stunden.
  const base = new Date(now);
  base.setMinutes(range === "day" && now.getMinutes() >= 30 ? 30 : 0, 0, 0);
  for (let i = n - 1; i >= 0; i--) out.push(base.getTime() - i * step);
  return out;
}

const blank = (slots) => slots.map(() => null);

function fromStats(rows, slots) {
  const acc = slots.map(() => ({ sum: 0, n: 0, lo: Infinity, hi: -Infinity }));
  let k = 0;
  for (const r of rows) {
    const t = new Date(r.start).getTime();
    if (t < slots[0] || num(r.mean) === null) continue;
    while (k < slots.length - 1 && slots[k + 1] <= t) k++;
    const a = acc[k];
    a.sum += r.mean; a.n++;
    a.lo = Math.min(a.lo, num(r.min) ?? r.mean);
    a.hi = Math.max(a.hi, num(r.max) ?? r.mean);
  }
  return acc.map((a) => (a.n ? { v: a.sum / a.n, lo: a.lo, hi: a.hi } : null));
}

/** Einzelne Zustände gelten bis zum nächsten: nach Dauer gewichtet mitteln, Ausfälle bleiben Lücken. */
function fromStates(rows, attr, slots) {
  const acc = slots.map(() => ({ sum: 0, d: 0, lo: Infinity, hi: -Infinity }));
  const now = Date.now();
  let attrs = {};
  const pts = rows.map((r) => {
    if (r.a) attrs = r.a;
    return { t: (r.lu ?? r.lc) * 1000, v: num(attr ? (r.s === "unavailable" ? null : attrs[attr] ?? null) : r.s) };
  });
  pts.forEach((p, i) => {
    const end = pts[i + 1]?.t ?? now;
    if (p.v === null) return;
    for (let k = 0; k < slots.length; k++) {
      const d = Math.min(end, slots[k + 1] ?? now) - Math.max(p.t, slots[k]);
      if (d <= 0) continue;
      const a = acc[k];
      a.sum += p.v * d; a.d += d;
      a.lo = Math.min(a.lo, p.v); a.hi = Math.max(a.hi, p.v);
    }
  });
  return acc.map((a) => (a.d ? { v: a.sum / a.d, lo: a.lo, hi: a.hi } : null));
}

/** Sensoren aus der Langzeitstatistik, alles andere (Thermostate) aus den aufgezeichneten Zuständen. */
export async function loadClimate(hass, sources, range) {
  const slots = makeSlots(range);
  const start = new Date(slots[0]).toISOString();
  const series = {};
  const errors = [];
  const plain = sources.filter((s) => !s.attr);
  let stats = {};
  if (plain.length) {
    try {
      stats = await hass.callWS({ type: "recorder/statistics_during_period", start_time: start, statistic_ids: plain.map((s) => s.id), period: { day: "5minute", week: "hour", month: "day" }[range], types: ["mean", "min", "max"] });
    } catch (e) { errors.push(e); }
  }
  for (const s of plain) if (stats[s.id]?.length) series[s.id] = fromStats(stats[s.id], slots);
  const rest = sources.filter((s) => !series[srcKey(s)]);
  // Zustände sind viel umfangreicher als Statistik, deshalb höchstens eine Woche.
  const from = new Date(Math.max(slots[0], Date.now() - WEEK)).toISOString();
  const ask = async (list, withAttrs) => {
    if (!list.length) return;
    try {
      const res = await hass.callWS({ type: "history/history_during_period", start_time: from, end_time: new Date().toISOString(), entity_ids: [...new Set(list.map((s) => s.id))], minimal_response: !withAttrs, no_attributes: !withAttrs });
      for (const s of list) series[srcKey(s)] = fromStates(res[s.id] || [], s.attr, slots);
    } catch (e) { errors.push(e); }
  };
  await Promise.all([ask(rest.filter((s) => !s.attr), false), ask(rest.filter((s) => s.attr), true)]);
  if (errors.length && !Object.keys(series).length) throw errors[0];
  return { range, slots, series, short: range === "month" ? rest.map(srcKey) : [] };
}

/** Reihe eines Raums. Der letzte Abschnitt ist oft noch ohne Statistik: dort gilt der aktuelle Wert. */
function seriesOf(d, src) {
  const s = [...(d.series[srcKey(src)] || blank(d.slots))];
  const i = s.length - 1;
  if (!s[i] && src.value !== null) s[i] = { v: src.value, lo: src.value, hi: src.value };
  return s;
}

function slotName(range, t) {
  const d = new Date(t);
  const time = (x) => x.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
  if (range === "month") return d.toLocaleDateString("de-DE", { weekday: "short", day: "numeric", month: "long" });
  return `${d.toLocaleDateString("de-DE", { weekday: "short" })} ${time(d)}`;
}

/** Beschriftungen der Zeitachse mit ihrer Stelle in Prozent. */
function xTicks(d) {
  const out = [];
  d.slots.forEach((t, i) => {
    const x = new Date(t);
    const full = !x.getMinutes() && !x.getHours();
    const hit = d.range === "day" ? !x.getMinutes() && x.getHours() % 6 === 0 : d.range === "week" ? full : i % 7 === 1;
    if (!hit) return;
    const at = ((d.range === "month" ? i + 0.5 : i) / d.slots.length) * 100;
    if (at < 4 || at > 96) return;
    out.push({ at, text: d.range === "day" ? `${x.getHours()} Uhr` : d.range === "week" ? x.toLocaleDateString("de-DE", { weekday: "short" }) : x.toLocaleDateString("de-DE", { day: "numeric", month: "numeric" }) });
  });
  return out;
}

function scale(kind, nums) {
  const K = KINDS[kind];
  let lo = Math.min(...nums);
  let hi = Math.max(...nums);
  const miss = (K.span - (hi - lo)) / 2;
  if (miss > 0) { lo -= miss; hi += miss; }
  const step = [1, 2, 5, 10, 20, 50].find((s) => Math.ceil(hi / s) - Math.floor(lo / s) <= 4) || 100;
  lo = Math.floor(lo / step) * step;
  hi = Math.ceil(hi / step) * step;
  if (kind === "hum") { lo = Math.max(0, lo); hi = Math.min(100, hi); }
  const ticks = [];
  for (let v = lo; v <= hi; v += step) ticks.push(v);
  return { lo, hi, ticks, y: (v) => 100 - ((v - lo) / (hi - lo)) * 100 };
}

const f2 = (v) => v.toFixed(2);
/** Zusammenhängende Abschnitte ohne Lücken. */
function runs(list) {
  const out = [];
  list.forEach((p, i) => { if (!p) return; if (i && list[i - 1]) out[out.length - 1].push([i, p]); else out.push([[i, p]]); });
  return out;
}

/** Liniendiagramm. `zone` ist der Wohlfühlbereich, `band` füllt zwischen lo und hi (kühlster bis wärmster Raum). */
function lineChart(ctx, d, { key, kind, name, pts, zone, band, tip }) {
  const known = pts.filter(Boolean);
  if (!known.length) return html`<p class="hint nodata">Noch kein Verlauf vorhanden.</p>`;
  const s = scale(kind, known.flatMap((p) => (band ? [p.lo, p.hi] : [p.v])));
  const n = pts.length;
  const x = (i) => f2(((i + 0.5) / n) * 100);
  const line = runs(pts).map((r) => `M${r.map(([i, p]) => `${x(i)} ${f2(s.y(p.v))}`).join("L")}${r.length === 1 ? "h0" : ""}`).join("");
  const area = band ? runs(pts).map((r) => `M${r.map(([i, p]) => `${x(i)} ${f2(s.y(p.hi))}`).join("L")}L${[...r].reverse().map(([i, p]) => `${x(i)} ${f2(s.y(p.lo))}`).join("L")}Z`).join("") : "";
  const z = zone && [Math.min(s.hi, zone[1]), Math.max(s.lo, zone[0])];
  const h = ctx.ui.climate.hover;
  const i = h?.k === key && h.i < n ? h.i : -1;
  const p = pts[i];
  const lo = Math.min(...known.map((q) => q.v));
  const hi = Math.max(...known.map((q) => q.v));
  return html`<div class="lc k-${kind}"><div class="lplot" tabindex="0" role="img" data-line="${key}" data-n="${n}" aria-label="${name}, ${RANGES[d.range]}: zwischen ${fmt(kind, lo)} und ${fmt(kind, hi)}. Pfeiltasten zeigen einzelne Werte.">
      ${z && z[0] > z[1] ? html`<div class="zone-ok" style="top:${f2(s.y(z[0]))}%;height:${f2(s.y(z[1]) - s.y(z[0]))}%"></div>` : ""}
      ${s.ticks.map((v) => html`<div class="gridl" style="top:${f2(s.y(v))}%"><span>${fmtNum(v)}</span></div>`)}
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${band ? html`<path class="band" d="${area}"></path>` : ""}<path class="ln" d="${line}"></path></svg>
      ${i >= 0 ? html`<div class="cross" style="left:${x(i)}%"></div>${p ? html`<i class="dot" style="left:${x(i)}%;top:${f2(s.y(p.v))}%"></i>` : ""}<div class="tip" style="${i < n / 2 ? `left:${x(i)}%` : `right:${f2(100 - x(i))}%`}"><small>${slotName(d.range, d.slots[i])}</small>${p ? html`<b>${fmt(kind, p.v)}</b>${tip(p)}` : html`<b>Keine Daten</b>`}</div>` : ""}</div>
    <div class="lx" aria-hidden="true">${xTicks(d).map((t) => html`<span style="left:${f2(t.at)}%">${t.text}</span>`)}</div></div>`;
}

// ---------------------------------------------------------------- Seite

/** Etagen mit Klimawerten. Die Wahl merkt sich jedes Gerät; gibt es die Etage nicht mehr, gilt das ganze Haus. */
function scopes(ctx, list) {
  const floors = ctx.model.floors.filter((f) => list.some((x) => x.room.floorId === f.id && (x.temp || x.hum)));
  return { floors, cur: floors.length > 1 ? floors.find((f) => f.id === local.get("climate-floor")) : undefined };
}

const badge = (r) => (r ? html`<span class="lv l-${r.tone}">${icon(r.icon)}${r.text}</span>` : "");

export function climateView(ctx) {
  const c = ctx.ui.climate;
  if (!climateReady(ctx)) return html`<div class="empty">${icon("mdi:thermometer")}<h1>${climateOn(ctx.cfg) ? "Noch keine Klimawerte" : "Klima ist ausgeschaltet"}</h1><p>${climateOn(ctx.cfg) ? "Wähle in den Räumen Geräte aus, die Temperatur oder Luftfeuchtigkeit messen." : "Der Reiter lässt sich in den Einstellungen wieder einschalten."}</p>${ctx.admin ? html`<button class="btn main" data-act="go" data-to="/einstellungen/${climateOn(ctx.cfg) ? "geraete" : "klima"}">${climateOn(ctx.cfg) ? "Geräte auswählen" : "Einstellungen öffnen"}</button>` : ""}</div>`;
  const every = visible(ctx);
  const { floors, cur } = scopes(ctx, every);
  const list = cur ? every.filter((x) => x.room.floorId === cur.id) : every;
  const main = overview(ctx, list);
  const d = c.data;
  const inside = list.filter((x) => x.room.zone === "in");
  const outside = list.filter((x) => x.room.zone === "out");
  const short = d ? list.filter((x) => [x.temp, x.hum].some((s) => s && d.short.includes(srcKey(s)))).map((x) => x.room.name) : [];
  return html`<header class="head"><div><h1>Klima</h1><p>${summary(ctx, list)}</p></div></header>
    <div class="kl-bar"><div class="seg" role="radiogroup" aria-label="Zeitraum">${Object.entries(RANGES).map(([k, l]) => html`<button role="radio" aria-checked="${k === c.range ? "true" : "false"}" data-act="cl-range" data-id="${k}">${l}</button>`)}</div>${d ? html`<button class="link" data-act="cl-table" aria-pressed="${c.table ? "true" : "false"}">${c.table ? "Als Diagramme" : "Als Tabelle"}</button>` : ""}</div>
    ${floors.length > 1 ? html`<div class="chips kl-floors" role="radiogroup" aria-label="Bereich der Übersicht">${[{ id: "", name: "Ganzes Haus" }, ...floors].map((f) => html`<button class="chip ${f.id === (cur?.id || "") && "on"}" role="radio" aria-checked="${f.id === (cur?.id || "") ? "true" : "false"}" data-act="cl-floor" data-id="${f.id}">${f.name}</button>`)}</div>` : ""}
    ${c.error ? html`<p class="hint kl-note">Der Verlauf lässt sich nicht laden: ${c.error}</p>` : short.length ? html`<p class="hint kl-note">Für ${short.join(", ")} reicht der Verlauf höchstens 7 Tage zurück, weil es dort keine Langzeitstatistik gibt.</p>` : ""}
    <div class="kl ${c.loading && d && "busy"}">${d && c.table ? table(ctx, d, list) : html`
      <section class="kl-top" aria-label="Übersicht ${cur?.name || "Ganzes Haus"}">${Object.keys(KINDS).map((k) => overviewCard(ctx, d, main, k, cur?.name || "Ganzes Haus"))}</section>
      ${[["Räume", inside], ["Draußen", outside]].map(([title, l]) => (l.length ? html`<section data-key="kl-${title}"><h2 class="kl-h">${title}</h2><div class="kl-rooms">${l.map((x) => roomCard(ctx, d, x))}</div></section>` : ""))}`}</div>`;
}

function summary(ctx, list) {
  const rated = list.filter((x) => (x.temp || x.hum) && ["general", "own"].includes(modeOf(ctx, x.room)));
  if (!rated.length) return plural(list.length, "Raum", "Räume");
  const off = rated.filter((x) => Object.keys(KINDS).some((k) => { const r = x[k] && rate(k, x[k].value, limitsOf(ctx, x.room, k)); return r && r.tone !== "ok"; }));
  const lost = rated.filter((x) => Object.keys(KINDS).some((k) => x[k] && x[k].value === null));
  const gone = lost.length ? `${lost.length === 1 ? lost[0].room.name : plural(lost.length, "Raum", "Räume")} nicht erreichbar` : "";
  if (off.length) return [`${off.length} von ${plural(rated.length, "Raum", "Räumen")} außerhalb des Wohlfühlbereichs`, gone].filter(Boolean).join(", ");
  return gone || (rated.length === 1 ? "Im Wohlfühlbereich" : "Alle Räume im Wohlfühlbereich");
}

const waiting = (ctx) => (ctx.ui.climate.error ? "" : html`<p class="hint nodata">Verlauf wird geladen …</p>`);

function overviewCard(ctx, d, list, kind, scope) {
  const K = KINDS[kind];
  const rooms = list.filter((x) => x[kind]);
  const now = rooms.filter((x) => x[kind].value !== null).sort((a, b) => b[kind].value - a[kind].value);
  if (!rooms.length) return "";
  const m = mid(now.map((x) => x[kind].value));
  // Nur ein Raum: dann wie in seiner Karte mit Einordnung statt Vergleich.
  const lim = rooms.length === 1 ? limitsOf(ctx, rooms[0].room, kind) : null;
  let chart = waiting(ctx);
  if (d) {
    const all = rooms.map((x) => seriesOf(d, x[kind]));
    const pts = d.slots.map((_, i) => {
      const v = all.map((s) => s[i]?.v).filter((y) => y !== undefined);
      return v.length ? { v: mid(v), lo: Math.min(...v), hi: Math.max(...v) } : null;
    });
    const many = rooms.length > 1;
    chart = lineChart(ctx, d, { key: `all-${kind}`, kind, name: `${K.title}, ${scope}`, pts, band: many, zone: lim && [lim[1], lim[2]], tip: (p) => (many ? html`<span>${fmt(kind, p.lo)} bis ${fmt(kind, p.hi)}</span>` : "") });
  }
  return html`<section class="card k-${kind}" data-key="kl-${kind}"><header><h2>${K.title}</h2><small>${rooms.length > 1 ? `Mittlerer von ${plural(rooms.length, "Raum", "Räumen")}` : rooms[0].room.name}</small></header>
    <div class="kl-now"><p class="hero">${m === null ? "–" : fmt(kind, m)}</p>${badge(rate(kind, m, lim))}${now.length > 1 ? html`<p class="ends"><span>${icon("mdi:arrow-up")}<b>${fmt(kind, now[0][kind].value)}</b>${now[0].room.name}</span><span>${icon("mdi:arrow-down")}<b>${fmt(kind, now[now.length - 1][kind].value)}</b>${now[now.length - 1].room.name}</span></p>` : ""}</div>
    ${chart}${d && rooms.length > 1 ? html`<div class="legend"><span><i class="lg-ln"></i>Mittlerer Raum</span><span><i class="lg-band"></i>Niedrigster bis höchster Raum</span></div>` : ""}
    ${rooms.length > 1 ? compare(ctx, [...now, ...rooms.filter((x) => x[kind].value === null)], kind) : ""}</section>`;
}

/** Alle Räume auf einer gemeinsamen Skala, der Wohlfühlbereich ist hinterlegt. */
function compare(ctx, rooms, kind) {
  const lims = rooms.map((x) => limitsOf(ctx, x.room, kind));
  const nums = [...rooms.map((x) => x[kind].value).filter((v) => v !== null), ...lims.filter(Boolean).flatMap((l) => [l[0], l[3]])];
  const lo = Math.min(...nums) - 1;
  const hi = Math.max(...nums) + 1;
  const at = (v) => f2(Math.min(100, Math.max(0, ((v - lo) / (hi - lo)) * 100)));
  return html`<ul class="cmp">${rooms.map((x, i) => {
    const v = x[kind].value;
    const l = lims[i];
    const r = rate(kind, v, l);
    return html`<li data-key="c-${kind}-${x.room.id}"><button data-act="more" data-id="${x[kind].id}"><span class="nm">${x.room.name}</span>${badge(r)}<b>${v === null ? "Nicht erreichbar" : fmt(kind, v)}</b><span class="track" aria-hidden="true">${l ? html`<i class="ok" style="left:${at(l[1])}%;width:${f2(at(l[2]) - at(l[1]))}%"></i>` : ""}${v === null ? "" : html`<i class="pin p-${r?.tone || "ok"}" style="left:${at(v)}%"></i>`}</span></button></li>`;
  })}</ul>`;
}

function roomCard(ctx, d, x) {
  return html`<article class="card kl-room" data-key="kr-${x.room.id}"><button class="kl-go" data-act="go" data-to="/raum/${encodeURIComponent(x.room.id)}"><i class="bub">${icon(x.room.icon)}</i><span><strong>${x.room.name}</strong></span>${icon("mdi:chevron-right")}</button>
    ${heaters(ctx, x).map((h) => html`<button class="heat ${h.active && "act"}" data-key="h-${h.id}" data-act="more" data-id="${h.id}">${icon("mdi:thermostat")}<span><small>${h.name}</small><strong>${h.lost ? html`<span class="lv l-warn">${h.mode}</span>` : h.mode}</strong>${h.act ? html`<small>${h.act}</small>` : ""}</span>${h.target ? html`<span class="soll"><small>Eingestellt</small><b>${h.target}</b></span>` : ""}</button>`)}
    ${x.temp || x.hum ? html`<div class="kl-pair">${Object.keys(KINDS).filter((k) => x[k]).map((k) => {
      const src = x[k];
      const lim = limitsOf(ctx, x.room, k);
      return html`<div class="kl-m k-${k}" data-key="m-${k}"><button class="kl-v" data-act="more" data-id="${src.id}"><small>${KINDS[k].title}</small><b>${src.value === null ? "–" : fmt(k, src.value)}</b>${src.value === null ? html`<span class="lv l-warn">Nicht erreichbar</span>` : badge(rate(k, src.value, lim))}</button>
        ${d ? lineChart(ctx, d, { key: `${x.room.id}-${k}`, kind: k, name: `${KINDS[k].title} ${x.room.name}`, pts: seriesOf(d, src), zone: lim && [lim[1], lim[2]], tip: (p) => (d.range !== "day" && fmt(k, p.lo) !== fmt(k, p.hi) ? html`<span>${fmt(k, p.lo)} bis ${fmt(k, p.hi)}</span>` : "") }) : waiting(ctx)}</div>`;
    })}</div>` : ""}</article>`;
}

function table(ctx, d, list) {
  return Object.keys(KINDS).map((k) => {
    const rows = list.filter((x) => x[k]);
    const heat = k === "temp" && rows.some((x) => x.s.climates.length);
    return rows.length ? html`<section class="card" data-key="kt-${k}"><header><h2>${KINDS[k].title} in ${KINDS[k].unit}</h2><small>${RANGES[d.range]}</small></header><div class="tbl full"><table><thead><tr><th>Raum</th><th>Jetzt</th><th>Tief</th><th>Mittel</th><th>Hoch</th><th>Einordnung</th>${heat ? html`<th>Heizung</th>` : ""}</tr></thead><tbody>${rows.map((x) => {
      const p = seriesOf(d, x[k]).filter(Boolean);
      const n = (v) => (Number.isFinite(v) ? fmtNum(v, KINDS[k].digits) : "–");
      return html`<tr><td>${x.room.name}</td><td>${n(x[k].value ?? NaN)}</td><td>${n(Math.min(...p.map((q) => q.lo)))}</td><td>${n(p.reduce((a, q) => a + q.v, 0) / p.length)}</td><td>${n(Math.max(...p.map((q) => q.hi)))}</td><td>${x[k].value === null ? "Nicht erreichbar" : rate(k, x[k].value, limitsOf(ctx, x.room, k))?.text || "–"}</td>${heat ? html`<td>${heaters(ctx, x).map(heatText).join(" / ") || "–"}</td>` : ""}</tr>`;
    })}</tbody></table></div></section>` : "";
  });
}

// ---------------------------------------------------------------- Einstellungen

/** Prüft eine geänderte Grenze. Liefert { changes } oder { error }. */
export function limitChange(ctx, id, value) {
  const [owner, kind, pos] = id.split("|");
  const K = KINDS[kind];
  const v = num(value);
  if (v === null || v < K.range[0] || v > K.range[1]) return { error: `Bitte einen Wert zwischen ${K.range[0]} und ${K.range[1]} ${K.unit} eingeben.` };
  const room = owner ? ctx.model.rooms.get(owner) : null;
  const cur = room ? saved(ctx, room) : null;
  // Die Reihenfolge bleibt gewahrt: Wer eine Grenze über die nächste schiebt, nimmt diese mit.
  const lim = ((room ? cur[kind] : null) || general(ctx, kind)).map((x, i) => (i === Number(pos) ? v : i < Number(pos) ? Math.min(x, v) : Math.max(x, v)));
  return { changes: { climate: room ? { [`room:${owner}`]: { ...cur, [kind]: lim } } : { [kind]: lim } } };
}
export function roomModeChange(ctx, id, mode) {
  const cur = ctx.cfg.climate[`room:${id}`] || {};
  // Eigene Werte starten mit den allgemeinen und bleiben gemerkt, wenn man kurz umschaltet.
  return { climate: { [`room:${id}`]: { ...cur, ...(mode === "own" ? { temp: cur.temp || general(ctx, "temp"), hum: cur.hum || general(ctx, "hum") } : {}), mode } } };
}

function limits(owner, kind, lim, title) {
  const K = KINDS[kind];
  const names = [`${K.words[0]} unter`, `${K.words[1]} unter`, `${K.words[3]} über`, `${K.words[4]} über`];
  return html`<div class="lim" role="group" aria-label="${title}">${names.map((l, i) => html`<label><span>${l}</span><span class="nr"><input type="number" inputmode="decimal" min="${K.range[0]}" max="${K.range[1]}" step="${K.step}" value="${lim[i]}" data-change="cl-limit" data-id="${owner}|${kind}|${i}"><small>${K.unit}</small></span></label>`)}</div>`;
}

export function climateSettings(ctx) {
  const c = ctx.cfg.climate;
  const on = climateOn(ctx.cfg);
  const list = measured(ctx);
  const inWizard = ctx.ui.wizard || !ctx.cfg.meta.setup_done;
  const own = Object.keys(KINDS).some((k) => c[k]);
  return html`<section class="inbox"><ul class="devs"><li class="dev"><div class="dev-main"><div class="dev-id">${icon("mdi:thermometer")}<span><strong>Reiter Klima anzeigen</strong><small>${!on ? "Ausgeschaltet." : climateReady(ctx) ? "Der Reiter ist sichtbar." : "Der Reiter erscheint, sobald ein Raum Temperatur oder Luftfeuchtigkeit misst."}</small></span></div><button class="sw" role="switch" aria-checked="${on ? "true" : "false"}" aria-label="Reiter Klima anzeigen" data-act="cl-show"><i></i></button></div></li></ul></section>
    <section class="inbox"><header><h3>Allgemeine Schwellenwerte</h3>${own ? html`<button class="link" data-act="cl-reset">Standard wiederherstellen</button>` : html`<small>Standard von Raumwerk</small>`}</header><ul class="devs">${Object.entries(KINDS).map(([k, K]) => {
      const l = general(ctx, k);
      return html`<li class="dev" data-key="cl-${k}"><div class="dev-main"><div class="dev-id">${icon(k === "temp" ? "mdi:thermometer" : "mdi:water-percent")}<span><strong>${K.title}</strong><small>${K.words[2]} von ${fmtNum(l[1], l[1] % 1 ? 1 : 0)} bis ${fmtNum(l[2], l[2] % 1 ? 1 : 0)} ${K.unit}</small></span></div>${limits("", k, l, K.title)}</div></li>`;
    })}</ul></section>
    <section class="inbox"><header><h3>Räume</h3></header>${list.length ? html`<ul class="devs">${list.map(({ room, temp, hum }) => {
      const m = modeOf(ctx, room);
      const now = [temp?.value != null && fmt("temp", temp.value), hum?.value != null && fmt("hum", hum.value)].filter(Boolean).join(", ");
      return html`<li class="dev" data-key="clr-${room.id}"><div class="dev-main"><div class="dev-id">${icon(room.icon)}<span><strong>${room.name}</strong><small>${now || (temp || hum ? "Nicht erreichbar" : "Nur Heizung, kein Messwert")}</small></span></div><select data-change="cl-mode" data-id="${room.id}" aria-label="Einordnung für ${room.name}">${Object.entries(MODES).map(([v, l]) => html`<option value="${v}" ${v === m && html`selected`}>${l}</option>`)}</select>
        ${m === "own" ? Object.keys(KINDS).filter((k) => (k === "temp" ? temp : hum)).map((k) => html`<div class="own" data-key="o-${k}"><small>${KINDS[k].title}</small>${limits(room.id, k, limitsOf(ctx, room, k), `${KINDS[k].title} ${room.name}`)}</div>`) : ""}</div></li>`;
    })}</ul><p class="hint gap">Räume ohne Einordnung zählen nicht in die Übersicht. Außenbereich und Technikräume sind so voreingestellt. Misst ein Raum mehrfach, gilt der Sensor, der dem Bereich in Home Assistant zugeordnet ist, sonst der mittlere Wert.</p>` : html`<p class="hint">In den ausgewählten Räumen misst noch kein Gerät Temperatur oder Luftfeuchtigkeit.</p>`}${inWizard || list.length ? "" : html`<button class="btn gap" data-act="go" data-to="/einstellungen/geraete">Geräte auswählen</button>`}</section>`;
}
