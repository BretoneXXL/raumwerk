// Eine Kachel je Funktion. Der Name öffnet immer den Detaildialog von Home Assistant.
import { html, icon, domainOf, num, stateText, attrText, shortName, fmtNum, stamped } from "./util.js";
import { OPENING } from "./model.js";

const GROUPS = [
  ["Licht", ["light"]],
  ["Klima", ["climate", "humidifier", "water_heater", "fan"]],
  ["Beschattung und Tore", ["cover", "valve"]],
  ["Medien", ["media_player"]],
  ["Schalter und Geräte", ["switch", "input_boolean", "vacuum", "lawn_mower", "siren", "select", "input_select", "number", "input_number", "todo", "calendar"]],
  ["Sicherheit", ["lock", "alarm_control_panel", "camera"]],
  ["Szenen und Aktionen", ["scene", "script", "button", "input_button"]],
];

const ICONS = {
  light: "mdi:lightbulb", switch: "mdi:power-socket-de", input_boolean: "mdi:toggle-switch-outline", fan: "mdi:fan", cover: "mdi:window-shutter",
  climate: "mdi:thermostat", humidifier: "mdi:air-humidifier", water_heater: "mdi:water-boiler", media_player: "mdi:speaker", lock: "mdi:lock",
  vacuum: "mdi:robot-vacuum", lawn_mower: "mdi:robot-mower", valve: "mdi:valve", alarm_control_panel: "mdi:shield-home", camera: "mdi:cctv",
  siren: "mdi:bullhorn", scene: "mdi:palette", script: "mdi:script-text-outline", button: "mdi:gesture-tap-button", input_button: "mdi:gesture-tap-button",
  automation: "mdi:robot-outline", sensor: "mdi:gauge", binary_sensor: "mdi:checkbox-blank-circle-outline",
};
const CLASS_ICONS = {
  temperature: "mdi:thermometer", humidity: "mdi:water-percent", carbon_dioxide: "mdi:molecule-co2", power: "mdi:flash", energy: "mdi:lightning-bolt",
  battery: "mdi:battery", door: "mdi:door", window: "mdi:window-closed-variant", motion: "mdi:motion-sensor", smoke: "mdi:smoke-detector",
  moisture: "mdi:water-alert", garage: "mdi:garage", illuminance: "mdi:brightness-5",
};
export const iconFor = (id, st) => st?.attributes.icon || CLASS_ICONS[st?.attributes.device_class] || ICONS[domainOf(id)] || "mdi:shape-outline";

const btn = (act, ic, label, data = "", cls = "") => html`<button class="ib ${cls}" data-act="${act}" ${data} aria-label="${label}" title="${label}">${icon(ic)}</button>`;
const svc = (id, service, ic, label, extra) => btn("svc", ic, label, html`data-id="${id}" data-svc="${service}" ${extra}`);
const slider = (id, kind, value, label) => html`<input class="slider" type="range" min="0" max="100" value="${value}" style="--v:${value}%" data-slide="${kind}" data-id="${id}" aria-label="${label}">`;
const toggle = (id, on, label) => html`<button class="sw" role="switch" aria-checked="${on ? "true" : "false"}" aria-label="${label}" data-act="svc" data-id="${id}" data-svc="${on ? "turn_off" : "turn_on"}"><i></i></button>`;

// Eine Gruppe wird nie auf zwei Spalten verteilt, sonst steht ihre Überschrift allein. Lange Gruppen nutzen die ganze Breite.
const span = (n, max) => (n > max ? "wide" : "");

export function roomGroups(ctx, room, ids) {
  const { hass } = ctx;
  const out = GROUPS.map(([title, domains]) => [title, ids.filter((id) => domains.includes(domainOf(id)))])
    .filter(([, l]) => l.length)
    .map(([title, l]) => html`<section class="group ${span(l.length, 4)}" data-key="g-${title}"><h2>${title}</h2><div class="tiles">${l.map((id) => tile(ctx, id, room))}</div></section>`);
  const readings = ids.filter((id) => ["sensor", "binary_sensor"].includes(domainOf(id)));
  if (readings.length) out.push(html`<section class="group ${span(readings.length, 8)}" data-key="g-werte"><h2>Messwerte und Melder</h2><div class="readings">${readings.map((id) => {
    const st = hass.states[id];
    const dc = st?.attributes.device_class;
    const warn = domainOf(id) === "binary_sensor" && st?.state === "on" && (OPENING.has(dc) || ["smoke", "gas", "moisture", "carbon_monoxide"].includes(dc));
    return html`<button class="reading ${warn && "warn"}" data-key="${id}" data-act="more" data-id="${id}">${icon(iconFor(id, st))}<span>${name(st, id, room)}</span><b>${stateText(hass, st)}</b></button>`;
  })}</div></section>`);
  return out;
}

const name = (st, id, room) => shortName(st?.attributes.friendly_name || id, room?.name);

function tile(ctx, id, room) {
  const { hass, ui } = ctx;
  const st = hass.states[id];
  if (!st) return "";
  const d = domainOf(id);
  const a = st.attributes;
  const nm = name(st, id, room);
  const off = st.state === "unavailable";
  let on = false;
  let side = "";
  let below = "";
  let sub = stateText(hass, st);

  if (off) sub = "Nicht erreichbar";
  else if (["light", "switch", "input_boolean", "fan", "humidifier", "siren"].includes(d)) {
    on = st.state === "on";
    side = toggle(id, on, nm);
    if (d === "light" && on && a.brightness != null) {
      const v = Math.max(1, Math.round(a.brightness / 2.55));
      sub = `${v} %`;
      below = slider(id, "light", v, `Helligkeit ${nm}`);
    } else if (d === "fan" && on && a.percentage != null) {
      sub = `${a.percentage} %`;
      below = slider(id, "fan", a.percentage, `Stufe ${nm}`);
    }
  } else if (d === "cover" || d === "valve") {
    on = st.state !== "closed";
    const s = d === "cover" ? "cover" : "valve";
    const risky = ["garage", "gate", "door"].includes(a.device_class);
    const pos = num(a.current_position);
    const open = risky && ui.armed !== id
      ? btn("arm", "mdi:arrow-up", "Öffnen (fragt nach)", html`data-id="${id}"`)
      : svc(id, `open_${s}`, risky ? "mdi:check" : "mdi:arrow-up", risky ? "Öffnen bestätigen" : "Öffnen");
    side = html`<div class="btns">${open}${svc(id, `stop_${s}`, "mdi:stop", "Anhalten")}${svc(id, `close_${s}`, "mdi:arrow-down", "Schließen")}</div>`;
    if (risky && ui.armed === id) sub = "Wirklich öffnen?";
    else if (pos !== null) {
      sub = pos === 0 ? "Geschlossen" : pos === 100 ? "Offen" : `${fmtNum(pos)} % offen`;
      if (!risky && d === "cover" && a.supported_features & 4) below = slider(id, "cover", pos, `Position ${nm}`);
    }
  } else if (d === "climate") {
    on = !["off"].includes(st.state);
    const t = num(a.temperature);
    const now = num(a.current_temperature);
    sub = [now !== null && `${fmtNum(now, 1)}° jetzt`, a.hvac_action ? attrText(hass, st, "hvac_action", a.hvac_action) : stateText(hass, st)].filter(Boolean).join(" · ");
    if (t !== null) {
      const step = a.target_temp_step || 0.5;
      side = html`<div class="btns temp">${btn("temp", "mdi:minus", "Kälter", html`data-id="${id}" data-d="${-step}"`)}<b>${fmtNum(ctx.ui.temps[id] ?? t, 1)}°</b>${btn("temp", "mdi:plus", "Wärmer", html`data-id="${id}" data-d="${step}"`)}</div>`;
    }
    const modes = a.hvac_modes || [];
    if (modes.length > 1) below = html`<div class="chips">${modes.map((m) => html`<button class="chip ${m === st.state && "on"}" data-act="hvac" data-id="${id}" data-mode="${m}">${hass.formatEntityState ? hass.formatEntityState(st, m) : m}</button>`)}</div>`;
  } else if (d === "media_player") {
    on = st.state === "playing";
    if (a.media_title) sub = [a.media_title, a.media_artist].filter(Boolean).join(" · ");
    side = html`<div class="btns">${["playing", "paused", "idle"].includes(st.state) ? svc(id, "media_play_pause", on ? "mdi:pause" : "mdi:play", on ? "Pause" : "Wiedergabe") : ""}${on && a.supported_features & 32 ? svc(id, "media_next_track", "mdi:skip-next", "Nächster Titel") : ""}</div>`;
    if (on && a.volume_level != null) below = slider(id, "volume", Math.round(a.volume_level * 100), `Lautstärke ${nm}`);
  } else if (d === "lock") {
    on = st.state !== "locked";
    if (st.state === "locked") {
      side = ui.armed === id ? html`<button class="txt danger" data-act="svc" data-id="${id}" data-svc="unlock">Aufschließen</button>` : btn("arm", "mdi:lock-open-variant-outline", "Aufschließen (fragt nach)", html`data-id="${id}"`);
      if (ui.armed === id) sub = "Wirklich aufschließen?";
    } else side = svc(id, "lock", "mdi:lock", "Abschließen");
  } else if (d === "vacuum") {
    on = st.state === "cleaning";
    // Ohne Saugroboter-Reiter öffnet sich der Dialog von Home Assistant.
    side = html`<button class="txt" ${ctx.cfg.vac.show !== false ? html`data-act="go" data-to="/sauger/${id}"` : html`data-act="more" data-id="${id}"`}>Öffnen</button>`;
  } else if (["scene", "script", "button", "input_button"].includes(d)) {
    sub = d === "scene" ? "Szene" : d === "script" ? "Skript" : "Aktion";
    side = svc(id, d === "button" || d === "input_button" ? "press" : "turn_on", "mdi:play", `${nm} ausführen`);
  } else if (d === "camera") {
    const pic = a.entity_picture;
    below = pic ? html`<button class="cam" data-act="more" data-id="${id}" aria-label="Kamera öffnen"><img alt="" src="${stamped(ctx.url(pic), ctx.tick)}"></button>` : "";
  }
  return html`<article class="tile ${on && "on"} ${off && "off"} d-${d}" data-key="${id}">
    <div class="tile-top"><button class="tile-id" data-act="more" data-id="${id}">${icon(iconFor(id, st))}<span><strong>${nm}</strong><small>${sub}</small></span></button>${side}</div>${below}</article>`;
}
