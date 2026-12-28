// Energie: Momentanwerte, Verlauf und Verbraucher. Grundlage ist das Energie-Dashboard von
// Home Assistant; Leistungssensoren lassen sich zusätzlich in Raumwerk festlegen.
import { html, icon, num, dead, domainOf, fmtNum, plural } from "./util.js";

const WATT = { mW: 0.001, W: 1, kW: 1000, MW: 1e6 };
const SOURCES = [["solar", "Solar"], ["battery", "Speicher"], ["grid", "Netz"]];
export const RANGES = { day: "Heute", week: "7 Tage", month: "30 Tage" };

export const fmtW = (w) => (Math.abs(w) < 1000 ? `${fmtNum(w)} W` : `${fmtNum(w / 1000, Math.abs(w) < 10000 ? 2 : 1)} kW`);
const fmtE = (k) => `${fmtNum(k, k < 10 ? 2 : k < 100 ? 1 : 0)} kWh`;

/** Leistung eines Sensors in Watt, null wenn gerade nichts Brauchbares da ist. */
export function watts(hass, id) {
  const st = hass.states[id];
  const v = dead(st) ? null : num(st.state);
  const f = WATT[st?.attributes.unit_of_measurement];
  return v === null || !f ? null : v * f;
}

export const powerSensors = (hass) => Object.keys(hass.states).filter((id) => domainOf(id) === "sensor" && WATT[hass.states[id].attributes.unit_of_measurement])
  .sort((a, b) => nameOf(hass, a).localeCompare(nameOf(hass, b), "de"));
const nameOf = (hass, id) => hass.states[id]?.attributes.friendly_name || id;

/** Bringt altes (flow_from/flow_to) und neues Netz-Format auf eine gemeinsame Form. */
export function readPrefs(p) {
  const o = { solar: [], gridIn: [], gridOut: [], battOut: [], battIn: [], gas: [], water: [], devices: [], rate: { solar: [], grid: [], battery: [], home: [] }, soc: [] };
  const put = (list, ...ids) => ids.forEach((id) => id && list.push(id));
  for (const s of p?.energy_sources || []) {
    if (o.rate[s.type]) put(o.rate[s.type], s.stat_rate, ...(s.power || []).map((x) => x.stat_rate));
    if (s.type === "solar") put(o.solar, s.stat_energy_from);
    if (s.type === "gas") put(o.gas, s.stat_energy_from);
    if (s.type === "water") put(o.water, s.stat_energy_from);
    if (s.type === "grid") {
      put(o.gridIn, s.stat_energy_from, ...(s.flow_from || []).map((x) => x.stat_energy_from));
      put(o.gridOut, s.stat_energy_to, ...(s.flow_to || []).map((x) => x.stat_energy_to));
    }
    if (s.type === "battery") {
      if (s.stat_energy_from) put(o.battOut, s.stat_energy_from); else put(o.battOut, s.stat_energy_to_home, s.stat_energy_to_grid);
      if (s.stat_energy_to) put(o.battIn, s.stat_energy_to); else put(o.battIn, s.stat_energy_from_grid, s.stat_energy_from_solar);
      put(o.soc, s.stat_soc);
    }
  }
  o.devices = (p?.device_consumption || []).map((d) => ({ stat: d.stat_consumption, rate: d.stat_rate, name: d.name }));
  o.hasMeter = !!(o.solar.length + o.gridIn.length + o.battOut.length);
  o.hasStats = o.hasMeter || !!(o.gas.length + o.water.length + o.devices.length);
  return o;
}

const prefsOf = (ctx) => ctx.ui.energy.prefs || readPrefs(null);

/** Welche Sensoren die Momentanwerte liefern: eigene Wahl vor Energie-Dashboard. */
function rateIds(ctx, role) {
  const own = ctx.cfg.energy[role];
  if (own) return ctx.hass.states[own] ? [own] : [];
  return (prefsOf(ctx).rate[role] || []).filter((id) => ctx.hass.states[id]);
}

export function live(ctx) {
  const { hass, cfg } = ctx;
  const sum = (role, sign = 1) => {
    const v = rateIds(ctx, role).map((id) => watts(hass, id)).filter((x) => x !== null);
    return v.length ? v.reduce((a, b) => a + b, 0) * sign : null;
  };
  // Vorzeichen wie in Home Assistant: Netz > 0 ist Bezug, Speicher > 0 ist Entladen.
  const solar = sum("solar");
  const grid = sum("grid", cfg.energy.grid && cfg.energy.grid_invert ? -1 : 1);
  const battery = sum("battery", cfg.energy.battery && cfg.energy.battery_invert ? -1 : 1);
  // Ohne eigenen Hauszähler lässt sich der Verbrauch nur mit bekanntem Netzwert ausrechnen.
  // Ein negatives Ergebnis heißt: Eine Quelle fehlt. Dann lieber keinen Wert als einen falschen.
  const calc = grid === null ? null : (solar || 0) + grid + (battery || 0);
  const home = sum("home") ?? (calc !== null && calc >= 0 ? calc : null);
  const socId = cfg.energy.soc || prefsOf(ctx).soc[0];
  return { solar, grid, battery, home, soc: num(hass.states[socId]?.state) };
}

export function consumers(ctx) {
  const own = ctx.cfg.energy.consumers;
  const list = own ? own.map((id) => ({ id })) : prefsOf(ctx).devices.filter((d) => d.rate).map((d) => ({ id: d.rate, name: d.name }));
  return list.filter((c) => ctx.hass.states[c.id]).map((c) => ({ ...c, name: c.name || nameOf(ctx.hass, c.id).replace(/\s+(Leistung|Power)$/i, ""), w: watts(ctx.hass, c.id) }));
}

/** Der Reiter erscheint nur, wenn es etwas zu zeigen gibt. */
export function energyReady(ctx) {
  if (ctx.cfg.energy.show === false) return false;
  return prefsOf(ctx).hasStats || ["solar", "grid", "battery", "home"].some((r) => rateIds(ctx, r).length) || consumers(ctx).length > 0;
}
export const energyPossible = (ctx) => prefsOf(ctx).hasStats || powerSensors(ctx.hass).length > 0;

// ---------------------------------------------------------------- Verlauf

export async function loadStats(hass, prefs, range) {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  if (range !== "day") start.setDate(start.getDate() - (range === "week" ? 6 : 29));
  const ids = [...new Set([...prefs.solar, ...prefs.gridIn, ...prefs.gridOut, ...prefs.battOut, ...prefs.battIn, ...prefs.gas, ...prefs.water, ...prefs.devices.map((d) => d.stat)])];
  if (!ids.length) return null;
  const res = await hass.callWS({ type: "recorder/statistics_during_period", start_time: start.toISOString(), statistic_ids: ids, period: range === "day" ? "hour" : "day", types: ["change"], units: { energy: "kWh", volume: "m³" } });
  const slots = [];
  for (let i = 0; i < (range === "day" ? 24 : range === "week" ? 7 : 30); i++) {
    const from = new Date(start);
    if (range === "day") from.setHours(i); else from.setDate(from.getDate() + i);
    slots.push({ from });
  }
  const at = (ms) => { let k = -1; for (let i = 0; i < slots.length; i++) if (slots[i].from.getTime() <= ms) k = i; return k; };
  const series = (list) => {
    const out = slots.map(() => 0);
    for (const id of list) for (const row of res[id] || []) { const k = at(new Date(row.start).getTime()); if (k >= 0) out[k] += row.change || 0; }
    return out;
  };
  const s = { solar: series(prefs.solar), gin: series(prefs.gridIn), gout: series(prefs.gridOut), bout: series(prefs.battOut), bin: series(prefs.battIn) };
  slots.forEach((x, i) => {
    x.home = Math.max(0, s.solar[i] + s.gin[i] + s.bout[i] - s.gout[i] - s.bin[i]);
    x.solar = Math.min(x.home, Math.max(0, s.solar[i] - s.gout[i] - s.bin[i]));
    x.battery = Math.min(x.home - x.solar, s.bout[i]);
    x.grid = Math.max(0, x.home - x.solar - x.battery);
  });
  const total = (l) => l.reduce((a, b) => a + b, 0);
  const isKwh = (id) => /Wh$/.test(hass.states[id]?.attributes.unit_of_measurement || "");
  return {
    range, slots, home: total(slots.map((x) => x.home)), gridUsed: total(slots.map((x) => x.grid)),
    solar: total(s.solar), gin: total(s.gin), gout: total(s.gout),
    gas: total(series(prefs.gas)), gasUnit: prefs.gas.some(isKwh) ? "kWh" : "m³", water: total(series(prefs.water)) * 1000,
    devices: prefs.devices.map((d) => ({ name: d.name || nameOf(hass, d.stat).replace(/\s+(Energie|Energy)$/i, ""), v: total(series([d.stat])) })).filter((d) => d.v > 0).sort((a, b) => b.v - a.v),
  };
}

const slotName = (range, d, long) => (range === "day" ? (long ? `${d.getHours()} bis ${d.getHours() + 1} Uhr` : `${d.getHours()}`)
  : d.toLocaleDateString("de-DE", long ? { weekday: "long", day: "numeric", month: "long" } : range === "week" ? { weekday: "short" } : { day: "numeric", month: "numeric" }));

function niceMax(v) {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  return [1, 2, 4, 6, 8, 10].map((m) => m * p).find((m) => m >= v);
}

function chart(ctx, d, used) {
  const max = niceMax(Math.max(...d.slots.map((s) => s.home)));
  const every = d.range === "day" ? 6 : d.range === "week" ? 1 : 5;
  const h = ctx.ui.energy.hover;
  const hs = d.slots[h];
  const tick = (v) => fmtNum(v, max < 4 ? 1 : 0);
  return html`<div class="chart" data-key="chart-${d.range}"><div class="plot">${[1, 0.5, 0].map((f) => html`<div class="gridl" style="bottom:${f * 100}%"><span>${tick(max * f)}</span></div>`)}
      <div class="cols">${d.slots.map((s, i) => html`<div class="col ${i === h && "hov"}" tabindex="0" data-bar="${i}" role="img" aria-label="${slotName(d.range, s.from, true)}: ${fmtE(s.home)}">${used.map(([k]) => (s[k] > max / 400 ? html`<i class="s-${k}" style="height:${(s[k] / max) * 100}%"></i>` : ""))}</div>`)}</div>
      ${hs ? html`<div class="tip" style="${h < d.slots.length / 2 ? `left:${((h + 1) / d.slots.length) * 100}%` : `right:${(1 - h / d.slots.length) * 100}%`}"><small>${slotName(d.range, hs.from, true)}</small><b>${fmtE(hs.home)}</b>${used.map(([k, l]) => html`<span><i class="s-${k}"></i><b>${fmtE(hs[k])}</b>${l}</span>`)}</div>` : ""}</div>
    <div class="xax">${d.slots.map((s, i) => html`<span>${i % every === 0 ? slotName(d.range, s.from) : ""}</span>`)}</div></div>`;
}

const table = (d, used) => html`<div class="tbl"><table><thead><tr><th>${d.range === "day" ? "Stunde" : "Tag"}</th>${used.map(([, l]) => html`<th>${l}</th>`)}<th>Gesamt</th></tr></thead><tbody>${d.slots.map((s) => html`<tr><td>${slotName(d.range, s.from, true)}</td>${used.map(([k]) => html`<td>${fmtNum(s[k], 2)}</td>`)}<td>${fmtNum(s.home, 2)}</td></tr>`)}</tbody></table><small>Angaben in kWh</small></div>`;

// ---------------------------------------------------------------- Seite

export function energyView(ctx) {
  if (!energyReady(ctx)) return html`<div class="empty">${icon("mdi:flash")}<h1>Energie ist noch nicht eingerichtet</h1><p>Lege Leistungssensoren fest oder richte das Energie-Dashboard von Home Assistant ein.</p>${ctx.admin ? html`<button class="btn main" data-act="go" data-to="/einstellungen/energie">Einrichten</button>` : ""}</div>`;
  const l = live(ctx);
  const e = ctx.ui.energy;
  const prefs = prefsOf(ctx);
  return html`<header class="head"><div><h1>Energie</h1></div></header>
    <div class="en">${nowCard(l)}${flowTiles(l)}${prefs.hasStats ? history(ctx, e, prefs) : ""}${nowConsumers(ctx, l)}${e.data?.devices.length ? periodConsumers(e.data) : ""}</div>`;
}

function nowCard(l) {
  const parts = SOURCES.map(([k, n]) => [k, n, Math.max(0, l[k] || 0)]).filter(([, , v]) => v >= 1);
  const sum = parts.reduce((a, [, , v]) => a + v, 0);
  if (l.home === null && !sum) return "";
  const pct = (v) => Math.round((v / sum) * 100);
  return html`<section class="card now"><h2>${l.home !== null ? "Das Haus verbraucht gerade" : "Die Quellen liefern gerade"}</h2><p class="hero">${fmtW(l.home ?? sum)}</p>
    ${parts.length > 1 || (parts.length && l.solar !== null) ? html`<div class="mix" role="img" aria-label="Strommix: ${parts.map(([, n, v]) => `${n} ${pct(v)} %`).join(", ")}">${parts.map(([k, n, v]) => html`<i class="s-${k}" style="flex-grow:${v}" title="${n}: ${fmtW(v)}, ${pct(v)} %">${pct(v) >= 12 ? `${pct(v)} %` : ""}</i>`)}</div>
      <div class="legend">${parts.map(([k, n, v]) => html`<span><i class="s-${k}"></i>${n}${pct(v) < 12 ? ` ${pct(v)} %` : ""}</span>`)}</div>` : ""}</section>`;
}

function flowTiles(l) {
  const t = (key, ic, label, value, sub) => html`<div class="stat"><i class="bub s-${key}">${icon(ic)}</i><span><small>${label}</small><b>${value}</b>${sub ? html`<small>${sub}</small>` : ""}</span></div>`;
  const out = [];
  if (l.solar !== null) out.push(t("solar", "mdi:solar-power-variant", "Solar", fmtW(Math.max(0, l.solar)), l.solar < 5 ? "Keine Erzeugung" : "Erzeugung"));
  if (l.grid !== null) out.push(t("grid", "mdi:transmission-tower", "Netz", fmtW(Math.abs(l.grid)), Math.abs(l.grid) < 5 ? "Ausgeglichen" : l.grid > 0 ? "Bezug" : "Einspeisung"));
  if (l.battery !== null || l.soc !== null) out.push(t("battery", "mdi:home-battery", "Speicher", l.soc !== null ? `${fmtNum(l.soc)} %` : fmtW(Math.abs(l.battery)), l.battery === null ? "" : Math.abs(l.battery) < 5 ? "Ruht" : `${l.battery > 0 ? "Entlädt" : "Lädt"}${l.soc !== null ? ` mit ${fmtW(Math.abs(l.battery))}` : ""}`));
  return out.length ? html`<section class="stats">${out}</section>` : "";
}

function history(ctx, e, prefs) {
  const d = e.data;
  const used = SOURCES.filter(([k]) => ({ solar: prefs.solar, battery: prefs.battOut, grid: prefs.gridIn })[k].length);
  const self = d && d.home > 0 && (prefs.solar.length || prefs.battOut.length) ? Math.round((1 - d.gridUsed / d.home) * 100) : null;
  const fact = (l, v) => html`<div><small>${l}</small><b>${v}</b></div>`;
  return html`<section class="card hist ${e.loading && d && "busy"}"><header><div class="seg" role="radiogroup" aria-label="Zeitraum">${Object.entries(RANGES).map(([k, l]) => html`<button role="radio" aria-checked="${k === e.range ? "true" : "false"}" data-act="range" data-id="${k}">${l}</button>`)}</div>
      ${d && prefs.hasMeter ? html`<button class="link" data-act="en-table" aria-pressed="${e.table ? "true" : "false"}">${e.table ? "Als Diagramm" : "Als Tabelle"}</button>` : ""}</header>
    ${!d ? html`<p class="hint">${e.error ? `Der Verlauf lässt sich nicht laden: ${e.error}` : "Verlauf wird geladen …"}</p>` : html`
      <div class="facts-row">${prefs.hasMeter ? fact("Verbrauch", fmtE(d.home)) : ""}${prefs.solar.length ? fact("Solarertrag", fmtE(d.solar)) : ""}${prefs.gridIn.length ? fact("Netzbezug", fmtE(d.gin)) : ""}${prefs.gridOut.length ? fact("Einspeisung", fmtE(d.gout)) : ""}${self !== null ? fact("Eigenversorgung", `${self} %`) : ""}${prefs.gas.length ? fact("Gas", `${fmtNum(d.gas, 1)} ${d.gasUnit}`) : ""}${prefs.water.length ? fact("Wasser", `${fmtNum(d.water)} l`) : ""}</div>
      ${prefs.hasMeter ? html`<h2>Verbrauch ${d.range === "day" ? "je Stunde" : "je Tag"} in kWh</h2>${used.length > 1 ? html`<div class="legend">${used.map(([k, l]) => html`<span><i class="s-${k}"></i>${l}</span>`)}</div>` : ""}${e.table ? table(d, used) : chart(ctx, d, used)}` : ""}`}</section>`;
}

function bars(rows) {
  const max = Math.max(...rows.map((r) => r.v), 1e-9);
  return html`<ul class="hbars">${rows.map((r) => {
    const inner = html`<span>${r.name}</span><b>${r.text}</b><i><i style="width:${(Math.max(0, r.v) / max) * 100}%"></i></i>`;
    return html`<li data-key="${r.key}">${r.id ? html`<button class="hb" data-act="more" data-id="${r.id}">${inner}</button>` : html`<div class="hb">${inner}</div>`}</li>`;
  })}</ul>`;
}

function nowConsumers(ctx, l) {
  const list = consumers(ctx).sort((a, b) => (b.w ?? -1) - (a.w ?? -1));
  if (!list.length) return "";
  const on = list.filter((c) => (c.w || 0) >= 1);
  const idle = list.length - on.length;
  const sum = on.reduce((a, c) => a + c.w, 0);
  return html`<section class="card"><header><h2>Verbraucher jetzt</h2>${l.home && sum <= l.home ? html`<small>${fmtW(sum)} von ${fmtW(l.home)} bekannt</small>` : ""}</header>${on.length ? bars(on.map((c) => ({ key: c.id, id: c.id, name: c.name, v: c.w, text: fmtW(c.w) }))) : ""}${idle ? html`<p class="hint">${plural(idle, "Gerät braucht", "Geräte brauchen")} gerade nichts.</p>` : ""}</section>`;
}

function periodConsumers(d) {
  return html`<section class="card"><header><h2>Größte Verbraucher</h2><small>${RANGES[d.range]}</small></header>${bars(d.devices.slice(0, 8).map((x) => ({ key: x.name, name: x.name, v: x.v, text: fmtE(x.v) })))}</section>`;
}

// ---------------------------------------------------------------- Einstellungen

export function energySettings(ctx) {
  const { hass, cfg } = ctx;
  const e = cfg.energy;
  const p = prefsOf(ctx);
  const found = [p.gridIn.length && "Netz", p.solar.length && "Solar", p.battOut.length && "Speicher", p.gas.length && "Gas", p.water.length && "Wasser", p.devices.length && plural(p.devices.length, "Verbraucher", "Verbraucher")].filter(Boolean);
  const power = powerSensors(hass);
  const socs = Object.keys(hass.states).filter((id) => domainOf(id) === "sensor" && hass.states[id].attributes.device_class === "battery");
  const role = (key, label, hint, ids, invert) => {
    const auto = key === "soc" ? p.soc[0] : p.rate[key]?.[0];
    const cur = e[key] || "";
    const w = cur && key !== "soc" ? watts(hass, cur) : null;
    const signed = w === null ? null : e[`${key}_invert`] ? -w : w;
    return html`<li class="dev" data-key="er-${key}"><div class="dev-main"><div class="dev-id"><span><strong>${label}</strong><small>${invert && signed !== null ? `Jetzt ${fmtW(Math.abs(signed))} ${signed >= 0 ? invert[0] : invert[1]}. Stimmt das nicht, drehe das Vorzeichen um.` : hint}</small></span></div>
      ${invert && cur ? html`<button class="chip ${e[`${key}_invert`] && "on"}" aria-pressed="${e[`${key}_invert`] ? "true" : "false"}" data-act="en-invert" data-id="${key}">Vorzeichen umkehren</button>` : ""}
      <select data-change="en-role" data-id="${key}" aria-label="${label}"><option value="" ${!cur && html`selected`}>${auto ? "Automatisch" : key === "home" ? "Wird berechnet" : "Nicht vorhanden"}</option>${ids.map((id) => html`<option value="${id}" ${id === cur && html`selected`}>${nameOf(hass, id)}</option>`)}</select></div></li>`;
  };
  const chosen = new Set(consumers(ctx).map((c) => c.id));
  const roles = new Set(["solar", "grid", "battery", "home"].flatMap((r) => rateIds(ctx, r)));
  const show = e.show !== false;
  return html`<section class="inbox"><ul class="devs"><li class="dev"><div class="dev-main"><div class="dev-id">${icon("mdi:flash")}<span><strong>Energie-Seite anzeigen</strong><small>${energyReady(ctx) ? "Der Reiter ist sichtbar." : show ? "Der Reiter erscheint, sobald unten etwas ausgewählt ist." : "Ausgeblendet."}</small></span></div><button class="sw" role="switch" aria-checked="${show ? "true" : "false"}" aria-label="Energie-Seite anzeigen" data-act="en-show"><i></i></button></div></li>
      <li class="dev"><div class="dev-main"><div class="dev-id">${icon(found.length ? "mdi:check-circle-outline" : "mdi:chart-bar")}<span><strong>Energie-Dashboard von Home Assistant</strong><small>${found.length ? `Verlauf und Summen kommen von dort: ${found.join(", ")}.` : "Noch nicht eingerichtet. Ohne geht nur die Momentananzeige, kein Verlauf."}</small></span></div><button class="btn" data-act="ha" data-to="/config/energy">${found.length ? "Bearbeiten" : "Einrichten"}</button></div></li></ul></section>
    <section class="inbox"><header><h3>Momentanwerte</h3></header>${power.length ? html`<ul class="devs">${role("solar", "Solar", "Aktuelle Leistung der Anlage", power)}${role("grid", "Netz", "Positiv heißt Bezug, negativ Einspeisung", power, ["Bezug", "Einspeisung"])}${role("battery", "Speicher", "Positiv heißt Entladen, negativ Laden", power, ["Entladen", "Laden"])}${role("soc", "Ladestand des Speichers", "In Prozent", socs)}${role("home", "Hausverbrauch", "Nur nötig, wenn ein eigener Zähler misst", power)}</ul>` : html`<p class="hint">In Home Assistant gibt es noch keinen Sensor, der Leistung in Watt misst.</p>`}</section>
    ${power.length ? html`<section class="inbox"><header><h3>Einzelne Verbraucher</h3><small>${chosen.size} ausgewählt</small></header><ul class="devs">${power.filter((id) => !roles.has(id)).map((id) => html`<li class="dev" data-key="ec-${id}"><button class="opt" role="checkbox" aria-checked="${chosen.has(id) ? "true" : "false"}" data-act="en-consumer" data-id="${id}"><i class="ck">${chosen.has(id) ? icon("mdi:check") : ""}</i><span><strong>${nameOf(hass, id)}</strong><small>${id}</small></span><b>${watts(hass, id) === null ? "–" : fmtW(watts(hass, id))}</b></button></li>`)}</ul></section>` : ""}`;
}
