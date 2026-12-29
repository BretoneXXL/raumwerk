// Anwesenheit: entweder die Personen aus Home Assistant oder Schalter (Helfer), die für Personen stehen.
import { html, icon, domainOf, dead, stateText } from "./util.js";

const nameOf = (hass, id) => hass.states[id]?.attributes.friendly_name || id;
export const byHelpers = (cfg) => cfg.head.presence === "helper";
export const helperPeople = (cfg) => cfg.head.people || [];

/** „Anna anwesend“ oder „Anwesenheit Anna“ steht für Anna. */
export function personName(name) {
  const short = name.replace(/(^|[\s_-])(ist\s+)?(anwesend|anwesenheit|zu\s?hause|zuhause|daheim|at home|home|presence)(?=$|[\s_-])/gi, " ").replace(/\s+/g, " ").trim();
  return short || name;
}

/** Alle Personen in einheitlicher Form. home ist null, wenn der Zustand unbekannt ist. */
export function people(ctx) {
  const { hass, cfg } = ctx;
  if (byHelpers(cfg)) {
    return helperPeople(cfg).filter((p) => hass.states[p.id]).map((p) => {
      const s = hass.states[p.id];
      const home = dead(s) ? null : s.state === "on";
      return { id: p.id, name: p.name || personName(nameOf(hass, p.id)), home, helper: true, text: home === null ? "Nicht erreichbar" : home ? "Zu Hause" : "Abwesend" };
    });
  }
  return Object.keys(hass.states).filter((id) => domainOf(id) === "person").map((id) => {
    const s = hass.states[id];
    return { id, name: nameOf(hass, id), home: dead(s) ? null : s.state === "home", text: stateText(hass, s) };
  });
}

/** Schalter, die für eine Person stehen können: Helfer und Schalter ohne Gerät, passende Namen zuerst. */
function candidates(hass) {
  const fits = (id) => /anwesen|zu\s?hause|zuhause|daheim|presence|_home\b/i.test(`${id} ${nameOf(hass, id)}`);
  return Object.keys(hass.states)
    .filter((id) => domainOf(id) === "input_boolean" || (domainOf(id) === "switch" && !hass.entities?.[id]?.device_id))
    .filter((id) => !hass.entities?.[id]?.hidden)
    .sort((a, b) => fits(b) - fits(a) || nameOf(hass, a).localeCompare(nameOf(hass, b), "de"));
}

export function presenceSettings(ctx) {
  const { hass, cfg } = ctx;
  const own = byHelpers(cfg);
  const list = people(ctx);
  const seg = html`<div class="seg" role="radiogroup" aria-label="Quelle der Anwesenheit">${[["person", "Personen"], ["helper", "Schalter"]].map(([v, l]) => html`<button role="radio" aria-checked="${(v === "helper") === own ? "true" : "false"}" data-act="presence" data-id="${v}">${l}</button>`)}</div>`;
  const hint = own ? "Schalter an heißt zu Hause, aus heißt abwesend." : "Raumwerk nutzt die Personen aus Home Assistant.";
  let body;
  if (!own) {
    body = list.length ? html`${list.map((p) => html`<li class="dev" data-key="pp-${p.id}"><div class="dev-main"><div class="dev-id">${icon("mdi:account")}<span><strong>${p.name}</strong><small>Jetzt: ${p.text}</small></span></div></div></li>`)}` : "";
  } else {
    const chosen = helperPeople(cfg);
    const ids = [...chosen.map((p) => p.id), ...candidates(hass).filter((id) => !chosen.some((p) => p.id === id))];
    body = html`${ids.map((id) => {
      const p = chosen.find((x) => x.id === id);
      const live = list.find((x) => x.id === id);
      return html`<li class="dev" data-key="ph-${id}"><div class="dev-main"><button class="dev-id" role="checkbox" aria-checked="${p ? "true" : "false"}" data-act="person" data-id="${id}"><i class="ck">${p ? icon("mdi:check") : ""}</i><span><strong>${nameOf(hass, id)}</strong><small>${!hass.states[id] ? "Gibt es in Home Assistant nicht mehr" : live ? `Jetzt: ${live.text}` : id}</small></span></button>
        ${live ? html`<input type="text" maxlength="40" value="${live.name}" data-change="person-name" data-id="${id}" aria-label="Name der Person für ${nameOf(hass, id)}">` : ""}</div></li>`;
    })}`;
  }
  const none = own ? candidates(hass).length + helperPeople(cfg).length === 0 : !list.length;
  const unknown = !own && list.length && list.every((p) => p.home === null);
  return html`<section class="inbox" data-key="presence"><header><h3>Anwesenheit</h3></header><ul class="devs"><li class="dev" data-key="p-mode"><div class="dev-main"><div class="dev-id">${icon("mdi:account")}<span><strong>Wer ist zu Hause?</strong><small>${hint}</small></span></div>${seg}</div></li>${body}</ul>
    ${none ? html`<p class="hint gap">${own ? "Es gibt noch keinen passenden Schalter. Lege in Home Assistant je Person einen Helfer vom Typ „Schalter“ an." : "In Home Assistant ist keine Person angelegt. Du kannst stattdessen Schalter verwenden."}</p>` : ""}
    ${unknown ? html`<p class="hint gap">Von keiner Person ist der Aufenthaltsort bekannt. Ohne Ortung in Home Assistant passen Schalter besser.</p>` : ""}
    ${own ? html`<button class="btn gap" data-act="ha" data-to="/config/helpers">Helfer in Home Assistant anlegen</button>` : ""}</section>`;
}
