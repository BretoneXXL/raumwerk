// Wetter neben der Uhr und der Wetterbericht dahinter. Die Vorhersage kommt per Abo von Home Assistant.
import { html, icon, domainOf, num, dead, fmtNum, stateText } from "./util.js";

const ICONS = {
  "clear-night": "weather-night", cloudy: "weather-cloudy", exceptional: "alert-circle-outline", fog: "weather-fog", hail: "weather-hail", lightning: "weather-lightning",
  "lightning-rainy": "weather-lightning-rainy", partlycloudy: "weather-partly-cloudy", pouring: "weather-pouring", rainy: "weather-rainy", snowy: "weather-snowy",
  "snowy-rainy": "weather-snowy-rainy", sunny: "weather-sunny", windy: "weather-windy", "windy-variant": "weather-windy-variant",
};
const wxIcon = (c) => icon(`mdi:${ICONS[c] || "weather-cloudy"}`);
const nameOf = (hass, id) => hass.states[id].attributes.friendly_name || id;

/** Alle Wetterquellen, die wahrscheinlichste zuerst: erreichbar, mit Vorhersage, am eigenen Zuhause. */
export function weatherIds(hass) {
  const score = (id) => (dead(hass.states[id]) ? 4 : 0) + (hass.states[id].attributes.supported_features & 7 ? 0 : 2) + (/home|zuhause/i.test(id) ? 0 : 1);
  return Object.keys(hass.states).filter((id) => domainOf(id) === "weather").sort((a, b) => score(a) - score(b) || a.localeCompare(b));
}
/** Gewählte Quelle; fehlt sie in Home Assistant, springt der Vorschlag ein. */
export function weatherId(ctx) {
  const own = ctx.cfg.head.weather;
  if (own === "none") return null;
  return ctx.hass.states[own] ? own : weatherIds(ctx.hass)[0] || null;
}
/** Welche Vorhersagen abonniert werden: eine für die Tage, eine für die Stunden. */
export const forecastTypes = (st) => { const f = st?.attributes.supported_features || 0; return [f & 1 ? "daily" : f & 4 ? "twice_daily" : null, f & 2 ? "hourly" : null].filter(Boolean); };

const day = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/** Fasst Einträge (täglich oder Tag/Nacht) nach Kalendertag zusammen. */
export function byDay(list) {
  const out = new Map();
  for (const f of list || []) {
    const k = day(new Date(f.datetime));
    if (k < day(new Date())) continue;
    const x = out.get(k) || { date: new Date(k), t: [], rain: null, mm: null, cond: null };
    x.t.push(...[f.temperature, f.templow].map((v) => num(v ?? null)).filter((v) => v !== null));
    if (!x.cond || f.is_daytime) x.cond = f.condition;
    const p = num(f.precipitation_probability ?? null);
    const mm = num(f.precipitation ?? null);
    if (p !== null) x.rain = Math.max(x.rain ?? 0, p);
    if (mm !== null) x.mm = (x.mm ?? 0) + mm;
    out.set(k, x);
  }
  return [...out.values()].map((x) => ({ ...x, high: x.t.length ? Math.max(...x.t) : null, low: x.t.length > 1 ? Math.min(...x.t) : null }));
}
const range = (d) => (d.high === null ? "" : d.low === null ? `${fmtNum(d.high)}°` : `${fmtNum(d.high)}° / ${fmtNum(d.low)}°`);
const forecast = (ctx, id) => (ctx.ui.wx.id === id ? ctx.ui.wx : { id });

export function weatherButton(ctx) {
  const id = weatherId(ctx);
  if (!id) return "";
  const st = ctx.hass.states[id];
  const t = num(st.attributes.temperature ?? null);
  const wx = forecast(ctx, id);
  const today = byDay(wx.daily || wx.twice_daily)[0];
  const text = dead(st) ? "Nicht erreichbar" : stateText(ctx.hass, st);
  const isToday = today && day(today.date) === day(new Date());
  return html`<button class="wx" data-act="dialog" data-type="weather" data-id="${id}" aria-label="Wetterbericht: ${text}${t !== null ? `, ${fmtNum(t)} Grad` : ""}">${wxIcon(st.state)}<span><b>${t !== null ? `${fmtNum(t)}°` : "–"}</b><small>${isToday && range(today) ? range(today) : text}</small></span></button>`;
}

const rain = (x) => (x.rain !== null && x.rain !== undefined ? `${fmtNum(x.rain)} %` : x.mm ? `${fmtNum(x.mm, 1)} mm` : "");

export function weatherDialog(ctx) {
  const { hass } = ctx;
  const id = weatherId(ctx);
  const close = html`<footer><button class="btn" data-act="close">Schließen</button></footer>`;
  if (!id) return html`<h2>Wetter</h2><p class="hint">Es ist keine Wetterquelle ausgewählt.</p>${close}`;
  const st = hass.states[id];
  const a = st.attributes;
  const wx = forecast(ctx, id);
  const days = byDay(wx.daily || wx.twice_daily).slice(0, 7);
  const hours = (wx.hourly || []).filter((h) => new Date(h.datetime).getTime() > Date.now() - 3600000).slice(0, 12);
  const t = num(a.temperature ?? null);
  const facts = [
    num(a.apparent_temperature ?? null) !== null && `Gefühlt ${fmtNum(num(a.apparent_temperature))}°`,
    num(a.humidity ?? null) !== null && `${fmtNum(num(a.humidity))} % Luftfeuchte`,
    num(a.wind_speed ?? null) !== null && `Wind ${fmtNum(num(a.wind_speed))} ${a.wind_speed_unit || "km/h"}`,
  ].filter(Boolean).join(", ");
  const ids = weatherIds(hass);
  return html`<header class="wx-head">${wxIcon(st.state)}<div><h2>${dead(st) ? "Nicht erreichbar" : stateText(hass, st)}</h2><small>${facts || nameOf(hass, id)}</small></div>${t !== null ? html`<p class="hero">${fmtNum(t)}°</p>` : ""}</header>
    ${hours.length ? html`<h3>Nächste Stunden</h3><ul class="hours" tabindex="0" aria-label="Nächste Stunden">${hours.map((h) => html`<li><small>${new Date(h.datetime).toLocaleTimeString("de-DE", { hour: "2-digit" })}</small>${wxIcon(h.condition)}<b>${num(h.temperature ?? null) !== null ? `${fmtNum(h.temperature)}°` : "–"}</b><small>${rain({ rain: num(h.precipitation_probability ?? null), mm: num(h.precipitation ?? null) }) || " "}</small></li>`)}</ul>` : ""}
    ${days.length ? html`<h3>Nächste Tage</h3><ul class="days">${days.map((d) => html`<li><span>${day(d.date) === day(new Date()) ? "Heute" : d.date.toLocaleDateString("de-DE", { weekday: "long" })}</span>${wxIcon(d.cond)}<small>${rain(d)}</small><b>${range(d)}</b></li>`)}</ul>` : ""}
    ${!days.length && !hours.length ? html`<p class="hint">${forecastTypes(st).length ? "Vorhersage wird geladen …" : "Diese Quelle liefert nur das aktuelle Wetter, keine Vorhersage."}</p>` : ""}
    ${ctx.admin && ids.length > 1 ? html`<label class="field"><span>Quelle</span>${picker(ctx, false)}</label>` : html`<small>Quelle: ${nameOf(hass, id)}</small>`}${close}`;
}

function picker(ctx, full) {
  const { hass, cfg } = ctx;
  const ids = weatherIds(hass);
  const own = cfg.head.weather;
  const cur = own === "none" || hass.states[own] ? own : full ? "" : ids[0];
  const opt = (v, l) => html`<option value="${v}" ${v === cur && html`selected`}>${l}</option>`;
  return html`<select data-change="weather" data-id="weather" aria-label="Wetterquelle">${full ? opt("", `Automatisch (${nameOf(hass, ids[0])})`) : ""}${ids.map((id) => opt(id, nameOf(hass, id)))}${full ? opt("none", "Kein Wetter anzeigen") : ""}</select>`;
}

export function weatherSettings(ctx) {
  const ids = weatherIds(ctx.hass);
  const id = weatherId(ctx);
  const st = ctx.hass.states[id];
  const sub = st ? `Jetzt: ${dead(st) ? "nicht erreichbar" : stateText(ctx.hass, st)}${forecastTypes(st).length ? "" : ". Diese Quelle liefert keine Vorhersage."}` : "Ausgeblendet";
  return html`<section class="inbox" data-key="wx-set"><header><h3>Wetter neben der Uhr</h3>${ids.length > 1 ? html`<small>${ids.length} Quellen gefunden</small>` : ""}</header>${ids.length
    ? html`<ul class="devs"><li class="dev"><div class="dev-main"><div class="dev-id">${st ? wxIcon(st.state) : icon("mdi:weather-cloudy")}<span><strong>Wetterbericht</strong><small>${sub}</small></span></div>${picker(ctx, true)}</div></li></ul>`
    : html`<p class="hint">In Home Assistant gibt es noch keine Wetterquelle. Füge dort eine Wetter-Integration hinzu, dann erscheint das Wetter von selbst.</p>`}</section>`;
}
