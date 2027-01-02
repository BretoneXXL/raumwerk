// Einrichtungsassistent und Einstellungen. Beide pflegen dieselben Entscheidungen.
import { html, icon, plural, domainOf, stateText, shortName, local } from "./util.js";
import { shownEntities, NO_FLOOR, NO_FLOOR_OUT } from "./model.js";
import { energySettings, energyPossible } from "./energy.js";
import { statusSettings } from "./status.js";
import { weatherSettings } from "./weather.js";
import { securitySettings, securityPossible } from "./security.js";
import { climateSettings, climatePossible, climateOn } from "./climate.js";
import { presenceSettings } from "./presence.js";
import { vacuumSettings, vacuumOn } from "./vacuum.js";
import { iconFor } from "./tiles.js";

/** Entscheidung zu einem Gerät: Entwurf vor Gespeichertem vor Vorschlag. */
export function choice(ctx, it) {
  const d = ctx.ui.draft.devices[it.key];
  return {
    show: d?.show ?? (it.known ? it.show : it.suggest && !!(it.haArea || it.isVacuum)),
    ent: d?.ent ?? it.ent,
  };
}
export const roomChoice = (ctx, r) => ctx.ui.draft.rooms[r.id] ?? (r.known ? r.on : true);
const placeChoice = (ctx, it) => (it.key in ctx.ui.draft.place ? ctx.ui.draft.place[it.key] : it.area) || "";

const check = (act, key, on, label) => html`<button class="ck" role="checkbox" aria-checked="${on ? "true" : "false"}" aria-label="${label}" data-act="${act}" data-id="${key}">${on ? icon("mdi:check") : ""}</button>`;

function what(ctx, it) {
  const L = { light: "Licht", switch: "Schalter", cover: "Beschattung", climate: "Heizung/Klima", media_player: "Medien", lock: "Schloss", vacuum: "Saugroboter", camera: "Kamera", fan: "Ventilator", humidifier: "Luftbefeuchter", valve: "Ventil", alarm_control_panel: "Alarmanlage", scene: "Szene", script: "Skript", input_boolean: "Schalter" };
  const set = new Set();
  for (const e of it.entities) {
    const d = domainOf(e.id);
    if (L[d]) set.add(L[d]);
    else if (e.core) set.add(d === "binary_sensor" ? "Melder" : "Sensor");
  }
  if (!set.size) set.add("nur Zusatzwerte");
  return [...set].slice(0, 3).join(", ");
}

/** Der ausklappbare Teil: welche Funktionen eines Geräts erscheinen. */
function functions(ctx, it, ent) {
  const on = new Set(shownEntities(it, ent));
  return html`<div class="funcs"><p>Diese Funktionen erscheinen im Raum:</p>${it.entities.map((e) => {
    const st = ctx.hass.states[e.id];
    return html`<button class="func" role="checkbox" aria-checked="${on.has(e.id) ? "true" : "false"}" data-act="ent" data-key="${e.id}" data-id="${it.key}" data-ent="${e.id}"><i class="ck">${on.has(e.id) ? icon("mdi:check") : ""}</i>${icon(iconFor(e.id, st))}<span>${shortName(st.attributes.friendly_name || e.id, it.name)}</span><small>${stateText(ctx.hass, st)}</small></button>`;
  })}</div>`;
}

const expander = (ctx, it) => (it.entities.length > 1
  ? html`<button class="more" data-act="expand" data-id="${it.key}" aria-expanded="${ctx.ui.open === it.key ? "true" : "false"}">${plural(it.entities.length, "Funktion", "Funktionen")}${icon(ctx.ui.open === it.key ? "mdi:chevron-up" : "mdi:chevron-down")}</button>` : "");

function deviceRow(ctx, it) {
  const c = choice(ctx, it);
  const first = it.entities[0].id;
  return html`<li class="dev ${c.show && "on"}" data-key="${it.key}"><div class="dev-main">${check("dev", it.key, c.show, `${it.name} anzeigen`)}
    <button class="dev-id" data-act="dev" data-id="${it.key}" tabindex="-1">${icon(iconFor(first, ctx.hass.states[first]))}<span><strong>${it.name}</strong><small>${[what(ctx, it), it.maker].filter(Boolean).join(" · ")}</small></span></button>
    ${expander(ctx, it)}</div>${ctx.ui.open === it.key ? functions(ctx, it, c.ent) : ""}</li>`;
}

/** Auswahlliste für Geräte, die in Home Assistant keinem Raum zugeordnet sind. */
function placeSelect(ctx, it, val, act) {
  const opt = (v, l) => html`<option value="${v}" ${v === val && html`selected`}>${l}</option>`;
  return html`<select data-change="${act}" data-id="${it.key}" aria-label="Raum für ${it.name}">${opt("", "Nicht anzeigen")}${it.isVacuum ? opt("_page", "Nur Saugroboter-Seite") : ""}
    ${ctx.model.floors.map((f) => html`<optgroup label="${f.name}">${f.all.map((r) => opt(r.id, r.name))}</optgroup>`)}</select>`;
}
function homelessRow(ctx, it) {
  const c = choice(ctx, it);
  const area = placeChoice(ctx, it);
  const val = !c.show ? "" : area || (it.isVacuum ? "_page" : "");
  const first = it.entities[0].id;
  return html`<li class="dev ${val && "on"}" data-key="${it.key}"><div class="dev-main"><div class="dev-id">${icon(iconFor(first, ctx.hass.states[first]))}<span><strong>${it.name}</strong><small>${[what(ctx, it), it.maker].filter(Boolean).join(" · ")}</small></span></div>${placeSelect(ctx, it, val, "place")}</div></li>`;
}

/** Etagen (und Räume ohne Etage) dem Innen- oder Außenbereich zuordnen. */
function zonePicker(ctx, onlyChosen) {
  const { model, ui } = ctx;
  const rows = [];
  for (const f of model.floors) {
    const rooms = f.all.filter((r) => !onlyChosen || roomChoice(ctx, r));
    if (!rooms.length) continue;
    if (f.id === NO_FLOOR || f.id === NO_FLOOR_OUT) for (const r of rooms) rows.push([`area:${r.id}`, r.name, "Raum ohne Etage", f.zone]);
    else rows.push([f.id, f.name, rooms.map((r) => r.name).join(", "), f.zone]);
  }
  return html`<ul class="devs">${rows.map(([key, name, sub, zone]) => {
    const z = ui.draft.zones[key] || zone;
    return html`<li class="dev" data-key="z-${key}"><div class="dev-main"><div class="dev-id">${icon(z === "out" ? "mdi:tree" : "mdi:home-floor-1")}<span><strong>${name}</strong><small>${sub}</small></span></div>
      <div class="seg" role="radiogroup" aria-label="Bereich für ${name}">${[["in", "Innen"], ["out", "Außen"]].map(([v, l]) => html`<button role="radio" aria-checked="${v === z ? "true" : "false"}" data-act="zone" data-id="${key}" data-v="${v}">${l}</button>`)}</div></div></li>`;
  })}</ul>`;
}
/** Alle Bereichsschlüssel mit ihrer aktuellen Wahl. */
const zoneChanges = (ctx) => Object.fromEntries(ctx.model.floors.flatMap((f) => (f.id === NO_FLOOR || f.id === NO_FLOOR_OUT ? f.all.map((r) => [`area:${r.id}`, f.zone]) : [[f.id, f.zone]]))
  .map(([k, zone]) => [k, ctx.ui.draft.zones[k] || zone]));

function roomPicker(ctx) {
  return ctx.model.floors.map((f) => {
    const all = f.all.every((r) => roomChoice(ctx, r));
    return html`<section class="pick-floor" data-key="${f.id}"><header><h3>${f.name}</h3><button class="link" data-act="floor-all" data-id="${f.id}" data-on="${all ? "0" : "1"}">${all ? "Keinen" : "Alle"} auswählen</button></header>
      <div class="pick-rooms">${f.all.map((r) => {
        const on = roomChoice(ctx, r);
        return html`<button class="pick ${on && "on"}" role="checkbox" aria-checked="${on ? "true" : "false"}" data-act="room-pick" data-id="${r.id}" data-key="${r.id}">${icon(r.icon)}<span><strong>${r.name}</strong><small>${plural(r.items.length, "Gerät", "Geräte")}</small></span><i class="ck">${on ? icon("mdi:check") : ""}</i></button>`;
      })}</div></section>`;
  });
}

const bulk = (id) => html`<div class="bulk"><button class="link" data-act="dev-all" data-id="${id}" data-on="1">Alle auswählen</button><button class="link" data-act="dev-all" data-id="${id}" data-on="0">Keines auswählen</button></div>`;

// ---------------------------------------------------------------- Assistent

/** Alle Reiter neben „Haus“. `can`: Es gibt etwas dafür. `on`: nicht ausgeschaltet. */
const pages = (ctx) => [
  { id: "vacuum", act: "vac-show", icon: "mdi:robot-vacuum", label: "Saugroboter", sub: "Karte, Räume und Automationen", can: ctx.model.vacuums.length > 0, on: vacuumOn(ctx.cfg) },
  { id: "energy", act: "en-show", icon: "mdi:flash", label: "Energie", sub: "Verbrauch, Solar und Speicher mit Verlauf", can: energyPossible(ctx), on: ctx.cfg.energy.show !== false },
  { id: "security", act: "sec-show", icon: "mdi:shield-home", label: "Sicherheit", sub: "Kameras, Fenster und Türen, Rollos, Bewegung", can: securityPossible(ctx), on: ctx.cfg.security.show !== false },
  { id: "climate", act: "cl-show", icon: "mdi:thermometer", label: "Klima", sub: "Temperatur und Luftfeuchtigkeit mit Verlauf", can: climatePossible(ctx), on: climateOn(ctx.cfg) },
];

function pagePicker(ctx) {
  const list = pages(ctx);
  const none = list.filter((p) => !p.can);
  return html`<ul class="devs"><li class="dev"><div class="dev-main"><div class="dev-id">${icon("mdi:home-variant")}<span><strong>Haus</strong><small>Etagen und Räume, immer dabei</small></span></div></div></li>${list.filter((p) => p.can).map((p) => html`<li class="dev" data-key="pg-${p.id}"><div class="dev-main"><div class="dev-id">${icon(p.icon)}<span><strong>${p.label}</strong><small>${p.sub}</small></span></div><button class="sw" role="switch" aria-checked="${p.on ? "true" : "false"}" aria-label="Reiter ${p.label} anzeigen" data-act="${p.act}"><i></i></button></div></li>`)}</ul>
    ${none.length ? html`<p class="hint gap">Ohne passende Geräte und deshalb nicht wählbar: ${none.map((p) => p.label).join(", ")}.</p>` : ""}`;
}

export function wizardSteps(ctx) {
  const { model } = ctx;
  const rooms = model.floors.flatMap((f) => f.all).filter((r) => roomChoice(ctx, r) && r.items.length);
  return [{ id: "rooms" }, ...(rooms.length || model.rooms.size ? [{ id: "zones" }] : []), ...(model.homeless.length ? [{ id: "homeless" }] : []), ...rooms.map((r) => ({ id: `r:${r.id}`, room: r })), { id: "tabs" }, ...pages(ctx).filter((p) => p.can && p.on).map((p) => ({ id: p.id })), { id: "head" }, { id: "done" }];
}

export function wizardView(ctx) {
  const { ui, model } = ctx;
  if (!ctx.admin) return html`<div class="wizard"><div class="empty">${icon("mdi:account-lock")}<h1>Noch nicht eingerichtet</h1><p>Ein Administrator muss Raumwerk einmal öffnen und Räume und Geräte auswählen.</p></div></div>`;
  if (!model.rooms.size) return html`<div class="wizard"><div class="empty">${icon("mdi:floor-plan")}<h1>Es fehlen noch Räume</h1><p>Lege in Home Assistant unter Einstellungen → Bereiche, Labels und Zonen Etagen und Räume an. Raumwerk übernimmt sie sofort.</p><button class="btn main" data-act="ha" data-to="/config/areas/dashboard">Räume anlegen</button></div></div>`;
  const steps = wizardSteps(ctx);
  const i = Math.max(0, steps.findIndex((s) => s.id === ui.step));
  const s = steps[i];
  let head;
  let body;
  if (s.id === "rooms") {
    head = ["Welche Räume möchtest du sehen?", "Etagen und Räume kommen aus Home Assistant. Abgewählte Räume erscheinen nirgends, auch ihre Geräte nicht."];
    body = roomPicker(ctx);
  } else if (s.id === "zones") {
    head = ["Was liegt innen, was außen?", "Das Dashboard zeigt Innen- und Außenbereich getrennt. Der Vorschlag richtet sich nach den Namen."];
    body = zonePicker(ctx, true);
  } else if (s.id === "tabs") {
    head = ["Welche Reiter möchtest du sehen?", "Für jeden eingeschalteten Reiter folgen gleich die passenden Einstellungen. Ein- und ausblenden kannst du sie auch später."];
    body = pagePicker(ctx);
  } else if (s.id === "climate") {
    head = ["Klima", "Temperatur und Luftfeuchtigkeit aller Räume mit Verlauf. Die Schwellenwerte bestimmen, was als angenehm gilt."];
    body = climateSettings(ctx);
  } else if (s.id === "vacuum") {
    head = ["Saugroboter", "Ein eigener Reiter mit Karte, Räumen und Automationen. Du kannst ihn auch ausschalten."];
    body = vacuumSettings(ctx);
  } else if (s.id === "energy") {
    head = ["Energie", "Die Energie-Seite erscheint, sobald hier oder im Energie-Dashboard von Home Assistant etwas eingerichtet ist. Du kannst den Schritt auch überspringen."];
    body = energySettings(ctx);
  } else if (s.id === "security") {
    head = ["Sicherheit", "Ein eigener Reiter für Kameras, Fenster und Türen, Rollos, Bewegung und Präsenz. Du kannst ihn auch ausschalten."];
    body = securitySettings(ctx);
  } else if (s.id === "head") {
    head = ["Statuszeile und Wetter", "Die Statuszeile zeigt über allen Seiten das Wichtigste. Der Vorschlag richtet sich nach deinen Geräten; du kannst ihn jetzt oder später anpassen."];
    body = headSettings(ctx);
  } else if (s.id === "homeless") {
    head = ["Geräte ohne Raum", "Diese Geräte sind in Home Assistant keinem Raum zugeordnet. Ordne die wichtigen hier zu, der Rest bleibt ausgeblendet. Home Assistant selbst wird dabei nicht verändert."];
    body = html`<ul class="devs">${model.homeless.map((it) => homelessRow(ctx, it))}</ul>`;
  } else if (s.room) {
    const n = s.room.items.filter((it) => choice(ctx, it).show).length;
    head = [s.room.name, `${n} von ${s.room.items.length} Geräten ausgewählt. Vorgeschlagen ist alles, was sich bedienen lässt oder das Raumklima misst.`];
    body = html`${bulk(s.room.id)}<ul class="devs">${s.room.items.map((it) => deviceRow(ctx, it))}</ul>`;
  } else {
    const rooms = [...model.rooms.values()].filter((r) => roomChoice(ctx, r));
    const n = [...model.items.values()].filter((it) => it.show && (!it.area || rooms.some((r) => r.id === it.area))).length;
    head = ["Alles ausgewählt", `${plural(rooms.length, "Raum", "Räume")} und ${plural(n, "Gerät", "Geräte")} sind dabei. Kommt in Home Assistant etwas hinzu, meldet es sich unter Einstellungen → Neu entdeckt.`];
    body = html`<ul class="sum">${rooms.map((r) => html`<li><span>${r.name}</span><b>${r.items.filter((it) => it.show).length}</b></li>`)}</ul>`;
  }
  return html`<div class="wizard" data-key="wizard"><div class="wiz-in">
    <div class="steps" role="progressbar" aria-valuemin="1" aria-valuemax="${steps.length}" aria-valuenow="${i + 1}" aria-label="Einrichtung">${steps.map((x, k) => html`<i class="${k <= i && "done"}"></i>`)}</div>
    <div class="wiz-body" data-key="step-${s.id}"><header class="wiz-head"><h1>${head[0]}</h1><p>${head[1]}</p></header>${body}</div>
    <footer class="wiz-foot">${i ? html`<button class="btn" data-act="step" data-to="${steps[i - 1].id}">Zurück</button>` : ctx.cfg.meta.setup_done ? html`<button class="btn" data-act="wizard-cancel">Abbrechen</button>` : html`<span></span>`}
      <button class="btn main" data-act="wizard-next" ${ctx.ui.busy && html`disabled`}>${s.id === "done" ? "Dashboard öffnen" : "Weiter"}</button></footer></div></div>`;
}

/** Was „Weiter“ speichert: alles, was auf dieser Seite zu sehen war, auch unveränderte Vorschläge. */
export function wizardChanges(ctx, s) {
  const { model } = ctx;
  if (s.id === "rooms") return { rooms: Object.fromEntries([...model.rooms.values()].map((r) => [r.id, roomChoice(ctx, r)])) };
  if (s.id === "zones") return { zones: zoneChanges(ctx) };
  if (["tabs", "vacuum", "energy", "security", "climate", "head"].includes(s.id)) return {};
  if (s.id === "homeless") {
    const out = { devices: {}, place: {} };
    for (const it of model.homeless) {
      const area = placeChoice(ctx, it);
      const c = choice(ctx, it);
      out.devices[it.key] = { show: c.show && !!(area || it.isVacuum), ent: c.ent };
      out.place[it.key] = area || null;
    }
    return out;
  }
  if (s.room) return { devices: Object.fromEntries(s.room.items.map((it) => [it.key, choice(ctx, it)])) };
  return { meta: { setup_done: true } };
}

// ---------------------------------------------------------------- Einstellungen

export function settingsView(ctx, tab) {
  const { model } = ctx;
  const tabs = ctx.admin
    ? [["neu", "Neu entdeckt", model.newCount], ["raeume", "Räume"], ["geraete", "Geräte"], ["sauger", "Saugroboter"], ["energie", "Energie"], ["sicherheit", "Sicherheit"], ["klima", "Klima"], ["status", "Status und Wetter"], ["anzeige", "Anzeige"]]
    : [["anzeige", "Anzeige"]];
  const cur = tabs.some(([t]) => t === tab) ? tab : tabs[0][0];
  const body = { neu: inbox, raeume: roomSettings, geraete: deviceSettings, sauger: vacuumSettings, energie: energySettings, sicherheit: securitySettings, klima: climateSettings, status: headSettings, anzeige: display }[cur](ctx);
  return html`<header class="head"><div><h1>Einstellungen</h1></div></header>
    <div class="tabs" role="tablist">${tabs.map(([t, l, n]) => html`<button role="tab" aria-selected="${t === cur ? "true" : "false"}" data-act="go" data-to="/einstellungen/${t}">${l}${n ? html`<em>${n}</em>` : ""}</button>`)}</div>
    <div class="set" data-key="set-${cur}">${body}</div>`;
}

const headSettings = (ctx) => html`${weatherSettings(ctx)}${presenceSettings(ctx)}${statusSettings(ctx)}`;

function inbox(ctx) {
  const { model } = ctx;
  const byRoom = new Map();
  for (const it of model.newItems) {
    const k = it.area || "";
    if (!byRoom.has(k)) byRoom.set(k, []);
    byRoom.get(k).push(it);
  }
  for (const r of model.newRooms) if (!byRoom.has(r.id)) byRoom.set(r.id, []);
  if (!byRoom.size) return html`<div class="empty">${icon("mdi:check-circle-outline")}<h2>Nichts Neues</h2><p>Über jedes Gerät ist entschieden. Neue Geräte und Räume aus Home Assistant erscheinen hier von selbst.</p></div>`;
  return html`<p class="lead">Seit der letzten Auswahl hinzugekommen. Bis du entscheidest, bleiben diese Geräte im Dashboard unsichtbar.</p>
    ${[...byRoom].map(([id, items]) => {
      const room = model.rooms.get(id);
      return html`<section class="inbox" data-key="in-${id}"><header><h3>${room ? room.name : "Ohne Raum"}${room && !room.known ? html`<span class="tag">Neuer Raum</span>` : ""}</h3>
        ${room && !room.known && !items.length ? html`<div class="row"><button class="btn" data-act="room-set" data-id="${id}" data-on="0">Ausblenden</button><button class="btn main" data-act="room-set" data-id="${id}" data-on="1">Anzeigen</button></div>`
          : items.length > 1 ? html`<div class="row"><button class="link" data-act="new-all" data-id="${id}" data-on="0">Alle ignorieren</button>${room ? html`<button class="link" data-act="new-all" data-id="${id}" data-on="1">Alle aufnehmen</button>` : ""}</div>` : ""}</header>
        ${items.length ? html`<ul class="devs">${items.map((it) => {
          const first = it.entities[0].id;
          const c = choice(ctx, it);
          return html`<li class="dev" data-key="${it.key}"><div class="dev-main"><div class="dev-id">${icon(iconFor(first, ctx.hass.states[first]))}<span><strong>${it.name}</strong><small>${[what(ctx, it), it.maker].filter(Boolean).join(" · ")}</small></span></div>
            ${room ? expander(ctx, it) : ""}<div class="row"><button class="btn" data-act="new" data-id="${it.key}" data-on="0">Ignorieren</button>${room ? html`<button class="btn main" data-act="new" data-id="${it.key}" data-on="1">Aufnehmen</button>` : html`<select data-change="new-place" data-id="${it.key}" aria-label="Raum für ${it.name}"><option value="" selected>In Raum aufnehmen …</option>${it.isVacuum ? html`<option value="_page">Nur Saugroboter-Seite</option>` : ""}${model.floors.map((f) => html`<optgroup label="${f.name}">${f.all.map((r) => html`<option value="${r.id}">${r.name}</option>`)}</optgroup>`)}</select>`}</div></div>
            ${ctx.ui.open === it.key ? functions(ctx, it, c.ent) : ""}</li>`;
        })}</ul>` : ""}</section>`;
    })}`;
}

function roomSettings(ctx) {
  return html`<p class="lead">Änderungen gelten sofort. Namen, Etagen und Zuordnung pflegst du in Home Assistant.</p>
    <section class="inbox"><header><h3>Innen- und Außenbereich</h3></header>${zonePicker(ctx, false)}</section><section class="inbox"><header><h2>Sichtbare Räume</h2></header>${roomPicker(ctx)}</section>
    <button class="btn" data-act="ha" data-to="/config/areas/dashboard">Räume in Home Assistant bearbeiten</button>`;
}

function deviceSettings(ctx) {
  const { model, ui } = ctx;
  const q = ui.search.trim().toLowerCase();
  const hit = (it) => !q || `${it.name} ${it.maker} ${it.entities.map((e) => e.id).join(" ")}`.toLowerCase().includes(q);
  const rooms = model.floors.flatMap((f) => f.rooms);
  const homeless = model.homeless.filter(hit);
  const parts = rooms.map((r) => [r, r.items.filter(hit)]).filter(([, l]) => l.length);
  return html`<label class="search">${icon("mdi:magnify")}<input type="search" placeholder="Gerät suchen" value="${ui.search}" data-input="search" aria-label="Gerät suchen"></label>
    ${parts.map(([r, l]) => html`<section class="inbox" data-key="d-${r.id}"><header><h3>${r.name}</h3><small>${l.filter((it) => it.show).length} von ${l.length} sichtbar</small></header><ul class="devs">${l.map((it) => deviceRow(ctx, it))}</ul></section>`)}
    ${homeless.length ? html`<section class="inbox" data-key="d-_"><header><h3>Ohne Raum in Home Assistant</h3></header><ul class="devs">${homeless.map((it) => homelessRow(ctx, it))}</ul></section>` : ""}
    ${!parts.length && !homeless.length ? html`<div class="empty"><p>Kein Gerät passt zu „${ui.search}“.</p></div>` : ""}
    ${model.goneKeys.length && !q ? html`<div class="note">${icon("mdi:broom")}<span>${plural(model.goneKeys.length, "gespeicherte Auswahl gehört", "gespeicherte Auswahlen gehören")} zu Geräten, die es in Home Assistant nicht mehr gibt.</span><button class="btn" data-act="clean">Aufräumen</button></div>` : ""}`;
}

function display(ctx) {
  const cur = local.get("theme") || "auto";
  return html`<section class="inbox"><header><h3>Darstellung auf diesem Gerät</h3></header><div class="chips">${[["auto", "Wie Home Assistant"], ["light", "Hell"], ["dark", "Dunkel"]].map(([v, l]) => html`<button class="chip ${v === cur && "on"}" data-act="theme" data-id="${v}">${l}</button>`)}</div></section>
    ${ctx.admin ? html`<section class="inbox"><header><h3>Einrichtung</h3></header><p class="lead">Geht noch einmal alle Räume und Geräte durch. Deine bisherige Auswahl ist vorausgefüllt.</p><button class="btn" data-act="wizard-start">Einrichtung erneut durchgehen</button></section>` : ""}`;
}
