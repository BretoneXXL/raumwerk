// Raumwerk: Einstiegspunkt. Zustand, Navigation, Aktionen und die Hausansicht.
import { html, icon, morph, domainOf, num, plural, fmtNum, stateText, local } from "./util.js";
import { buildModel, roomStatus, shownEntities } from "./model.js";
import { roomGroups } from "./tiles.js";
import { wizardView, wizardSteps, wizardChanges, settingsView, choice, roomChoice } from "./setup.js";
import { vacuumView, vacuumDialog, vacuumOn, loadVacuum, chosenAutos, savedHelpers, helpersOf, buildAutomation } from "./vacuum.js";
import { energyView, energyReady, readPrefs, loadStats, live, consumers, fmtW } from "./energy.js";
import { statusLine, statusDialog, statusKeys, batteryDialog, batteryPick, batteryChanges } from "./status.js";
import { securityView, securityReady, securityLine, cameras } from "./security.js";
import { climateView, climateReady, climateLine, climateOn, climateSig, climateSources, loadClimate, limitChange, roomModeChange } from "./climate.js";
import { helperPeople } from "./presence.js";
import { weatherButton, weatherDialog, weatherId, forecastTypes } from "./weather.js";
import { CSS } from "./styles.js";

const SECTIONS = ["rooms", "devices", "place", "vac", "zones", "energy", "head", "security", "climate", "meta"];
/** Die Etage, mit der man anfängt: innen vor außen, dann möglichst ebenerdig. */
const ground = (floors) => [...floors].sort((a, b) => (a.zone === "out") - (b.zone === "out") || Math.abs(a.level ?? 99) - Math.abs(b.level ?? 99))[0];
const emptyDraft = () => ({ rooms: {}, devices: {}, place: {}, zones: {} });

class RaumwerkPanel extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this.shadowRoot.innerHTML = `<style>${CSS}</style><div id="app"></div>`;
    this._app = this.shadowRoot.getElementById("app");
    this._cfg = null;
    this._error = "";
    this._path = "";
    this._tick = Math.floor(Date.now() / 5000);
    this.ui = { step: "rooms", wizard: false, draft: emptyDraft(), open: null, search: "", armed: null, temps: {}, vac: {}, picked: [], map: { z: 1, x: 0, y: 0 }, energy: { prefs: null, range: "day", data: null, hover: null, table: false, loading: false, error: "" }, climate: { range: "day", data: null, hover: null, table: false, loading: false, error: "" }, wx: { id: null }, dialog: null, toast: "", busy: false };
    this._bind();
  }

  // ---- Eigenschaften, die Home Assistant setzt
  set hass(h) {
    const first = !this._hass;
    this._hass = h;
    if (first) { this._subscribe(); this._loadPrefs(); }
    this._later();
  }
  get hass() { return this._hass; }
  set narrow(v) { this._narrow = v; this._later(); }
  set panel(v) { this._panel = v; }
  set route(r) {
    this._route = r;
    if (this._path === (r?.path || "")) return;
    this._path = r?.path || "";
    if (/^\/(energie|einstellungen\/energie)/.test(this._path) && this._hass) this._loadPrefs();
    this.ui.energy.hover = null;
    this.ui.climate.hover = null;
    this.ui.open = null;
    this.ui.search = "";
    this.ui.draft = this._setup() ? this.ui.draft : emptyDraft();
    this._later();
    this._top = true;
  }

  /**
   * Neuere Home-Assistant-Versionen halten rund ums Panel Platz für Statusleiste und Home-Balken frei.
   * Raumwerk füllt den Bildschirm selbst und gleicht genau diesen Abstand aus, sonst rutscht die Navigation hinaus.
   */
  _fit() {
    const p = this.parentElement && getComputedStyle(this.parentElement);
    for (const [k, v] of [["--pt", p?.paddingTop || "0px"], ["--pb", p?.paddingBottom || "0px"]]) if (this.style.getPropertyValue(k) !== v) this.style.setProperty(k, v);
  }

  connectedCallback() {
    this._fit();
    this._onSize = () => this._fit();
    window.addEventListener("resize", this._onSize);
    if (this._hass && !this._unsub) this._subscribe();
    // Kamerabilder und Live-Karte: neues Bild alle 5 Sekunden, aber nur solange die Seite zu sehen ist.
    this._timer = setInterval(() => {
      if (document.hidden) return;
      this._tick = Math.floor(Date.now() / 5000);
      if (this._path.startsWith("/energie") && Date.now() - (this._statsAt || 0) > 300000) this._loadPrefs();
      this._later();
    }, 5000);
  }
  disconnectedCallback() {
    clearInterval(this._timer);
    window.removeEventListener("resize", this._onSize);
    this._unsub?.then((f) => f?.()).catch(() => {});
    this._unsub = null;
    this._dropWeather();
  }

  _subscribe() {
    this._unsub = this._hass.connection.subscribeMessage((cfg) => {
      this._cfg = Object.fromEntries(SECTIONS.map((s) => [s, cfg[s] || {}]));
      this._error = "";
      this._model = null;
      this._later();
    }, { type: "raumwerk/subscribe" });
    this._unsub.catch((e) => {
      this._error = e?.message || "Keine Verbindung zur Raumwerk-Integration";
      this._unsub = null;
      this._later();
    });
  }

  /** Energie-Dashboard lesen und, wenn die Seite offen ist, den Verlauf dazu. */
  async _loadPrefs() {
    const e = this.ui.energy;
    this._statsAt = Date.now();
    try { e.prefs = readPrefs(await this._hass.callWS({ type: "energy/get_prefs" })); } catch { e.prefs = readPrefs(null); }
    this._later();
    if (!this._path.startsWith("/energie") || !e.prefs.hasStats) return;
    const range = e.range;
    e.loading = true;
    this._later();
    try {
      const data = await loadStats(this._hass, e.prefs, range);
      if (range === e.range) { e.data = data; e.error = ""; e.hover = null; }
    } catch (x) {
      if (range === e.range) { e.data = null; e.error = x?.message || "keine Antwort"; }
    } finally {
      if (range === e.range) e.loading = false;
      this._later();
    }
  }

  /** Klimaverlauf laden, wenn die Seite offen ist: bei anderem Zeitraum, anderen Sensoren und sonst alle fünf Minuten. */
  async _needClimate(ctx) {
    const c = this.ui.climate;
    const sig = climateSig(ctx);
    if (sig === this._clSig && Date.now() - this._clAt < 300000) return;
    this._clSig = sig;
    this._clAt = Date.now();
    c.loading = true;
    try {
      const data = await loadClimate(this._hass, climateSources(ctx), c.range);
      if (sig === this._clSig) { c.data = data; c.error = ""; }
    } catch (x) {
      if (sig === this._clSig) { c.error = x?.message || "keine Antwort"; if (c.data?.range !== c.range) c.data = null; }
    } finally {
      if (sig === this._clSig) c.loading = false;
      this._later();
    }
  }

  /** Vorhersage der gewählten Wetterquelle abonnieren; bei anderer Quelle das alte Abo lösen. */
  _needWeather(ctx) {
    const id = weatherId(ctx);
    const types = id ? forecastTypes(ctx.hass.states[id]) : [];
    const key = `${id}|${types}`;
    if (key === this._wxKey || !this.isConnected) return;
    this._dropWeather();
    this._wxKey = key;
    this.ui.wx = { id };
    this._wxSubs = types.map((type) => {
      const p = this._hass.connection.subscribeMessage((m) => {
        if (this._wxKey !== key) return;
        this.ui.wx = { ...this.ui.wx, [m.type]: m.forecast || [] };
        this._later();
      }, { type: "weather/subscribe_forecast", forecast_type: type, entity_id: id });
      // Kurz nach dem Start kennt Home Assistant die Quelle manchmal noch nicht: später erneut versuchen.
      p.catch(() => { clearTimeout(this._wxT); this._wxT = setTimeout(() => { if (this._wxKey === key) { this._dropWeather(); this._later(); } }, 60000); });
      return p;
    });
  }
  _dropWeather() {
    for (const p of this._wxSubs || []) p.then((f) => f?.()).catch(() => {});
    this._wxSubs = [];
    this._wxKey = null;
  }

  // ---- Zeichnen
  _later() {
    if (this._queued) return;
    this._queued = true;
    // Kein requestAnimationFrame: Das steht in verdeckten Fenstern still.
    setTimeout(() => { this._queued = false; this._render(); }, 16);
  }

  _setup() { return this.ui.wizard || !this._cfg?.meta.setup_done; }

  _ctx() {
    const h = this._hass;
    const n = Object.keys(h.states).length;
    const k = [h.entities, h.devices, h.areas, h.floors, this._cfg, n];
    if (!this._model || k.some((v, i) => v !== this._modelKey[i])) {
      this._model = buildModel(h, this._cfg);
      this._modelKey = k;
    }
    return { hass: h, cfg: this._cfg, model: this._model, ui: this.ui, admin: !!h.user?.is_admin, tick: this._tick, url: (p) => (h.hassUrl && !/^(https?:|data:|blob:)/.test(p) ? h.hassUrl(p) : p) };
  }

  _render() {
    if (!this._hass) return;
    this._fit();
    const theme = local.get("theme") || "auto";
    const dark = theme === "dark" || (theme === "auto" && !!this._hass.themes?.darkMode);
    this.classList.toggle("dark", dark);
    let out;
    if (!this._cfg) out = html`<div class="wizard"><div class="empty">${this._error ? html`${icon("mdi:lan-disconnect")}<h1>Raumwerk antwortet nicht</h1><p>${this._error}. Prüfe unter Einstellungen → Geräte & Dienste, ob die Integration geladen ist, und lade die Seite neu.</p>` : html`<p>Lädt …</p>`}</div></div>`;
    else {
      const ctx = this._ctx();
      this._needWeather(ctx);
      const dlg = this.ui.dialog;
      out = html`${this._setup() ? wizardView(ctx) : this._frame(ctx)}${dlg ? html`<div class="veil" data-key="veil" data-act="veil"><div class="dialog" role="dialog" aria-modal="true" tabindex="-1">${({ status: statusDialog, weather: weatherDialog, batteries: batteryDialog }[dlg.type] || vacuumDialog)(ctx, dlg)}</div></div>` : ""}${this.ui.toast ? html`<div class="toast" role="status" data-key="toast">${this.ui.toast}</div>` : ""}`;
    }
    const s = String(out);
    if (s !== this._last) {
      this._last = s;
      const t = document.createElement("template");
      t.innerHTML = s;
      morph(this._app, t.content);
    }
    for (const el of this._app.querySelectorAll("raumwerk-live")) el.hass = this._hass;
    if (this._top) {
      this._top = false;
      for (const el of this._app.querySelectorAll("main, .wizard")) el.scrollTo(0, 0);
    }
  }

  _frame(ctx) {
    const { model, hass } = ctx;
    const [, page = "", rawArg = ""] = this._path.split("/");
    const arg = decodeURIComponent(rawArg);
    const floors = model.floors.filter((f) => f.rooms.length);
    const room = page === "raum" ? model.rooms.get(arg) : null;
    const floorId = room?.floorId || (page === "etage" ? arg : local.get("floor"));
    const floor = floors.find((f) => f.id === floorId) || ground(floors);
    if (floor && ["", "etage", "raum"].includes(page)) local.set("floor", floor.id);
    let main;
    let cur = "haus";
    if (page === "sauger") { cur = "sauger"; main = vacuumView(ctx, arg); if (vacuumOn(ctx.cfg)) this._needVacuum(ctx, arg); }
    else if (page === "energie") { cur = "energie"; main = energyView(ctx); }
    else if (page === "sicherheit") { cur = "sicherheit"; main = securityView(ctx); }
    else if (page === "klima") { cur = "klima"; if (climateReady(ctx)) this._needClimate(ctx); main = climateView(ctx); }
    else if (page === "einstellungen") { cur = "einstellungen"; main = settingsView(ctx, arg); }
    else main = html`<div class="haus ${!floors.length && "solo"}">${floors.length ? this._zones(ctx, floors, floor, room) : ""}<div class="haus-main" data-key="${room?.on ? `r-${room.id}` : `f-${floor?.id}`}">${room?.on ? this._room(ctx, room, floor) : this._floor(ctx, floor)}</div></div>`;
    const menu = this._narrow || hass.dockedSidebar === "always_hidden";
    const lit = floors.flatMap((f) => f.rooms).reduce((n, r) => n + roomStatus(hass, r).lit.length, 0);
    const date = (o) => new Date().toLocaleString("de-DE", o);
    const news = ctx.admin ? model.newCount : 0;
    const nav = (id, to, ic, label, sub, active) => html`<button class="nt ${cur === id && "on"} ${active && "busy"} n-${id}" ${cur === id && html`aria-current="page"`} data-act="go" data-to="${to}" data-key="n-${id}"><i class="bub">${icon(ic)}</i><span><strong>${label}</strong><small>${sub}</small></span></button>`;
    // Reiter nur, wenn Geräte dafür ausgewählt und eingerichtet sind und niemand sie ausgeschaltet hat.
    const vac = model.vacuums.length && vacuumOn(ctx.cfg) ? hass.states[(model.vacuums.find((v) => hass.states[v.id].state === "cleaning") || model.vacuums[0]).id] : null;
    let energy = "";
    if (energyReady(ctx)) {
      const l = live(ctx);
      const now = l.home !== null ? fmtW(l.home) : l.solar !== null ? `${fmtW(l.solar)} Solar` : "";
      const used = consumers(ctx).reduce((a, c) => a + (c.w || 0), 0);
      energy = nav("energie", "/energie", "mdi:flash", "Energie", now || (used ? fmtW(used) : "Verlauf"));
    }
    return html`<div class="app p-${cur} ${room?.on && "in-room"}" data-key="app">
      <header class="top">${menu ? html`<button class="ib" data-act="menu" aria-label="Home-Assistant-Menü">${icon("mdi:menu")}</button>` : ""}
        <nav>${nav("haus", floor ? `/etage/${encodeURIComponent(floor.id)}` : "/", "mdi:home-variant", "Haus", lit ? `${plural(lit, "Licht", "Lichter")} an` : "Alles dunkel")}${vac ? nav("sauger", "/sauger", "mdi:robot-vacuum", "Saugroboter", vac.state === "unavailable" ? "Nicht erreichbar" : stateText(hass, vac), vac.state === "cleaning") : ""}${energy}${securityReady(ctx) ? nav("sicherheit", "/sicherheit", "mdi:shield-home", "Sicherheit", securityLine(ctx)) : ""}${climateReady(ctx) ? nav("klima", "/klima", "mdi:thermometer", "Klima", climateLine(ctx)) : ""}</nav>
        <div class="side">${weatherButton(ctx)}<div class="clock"><time>${date({ hour: "2-digit", minute: "2-digit" })}</time><span class="date lg"><b>${date({ weekday: "long" })}</b><small>${date({ day: "numeric", month: "long" })}</small></span><span class="date sm"><b>${date({ weekday: "short" })}</b><small>${date({ day: "numeric", month: "short" })}</small></span></div><button class="ib gear ${cur === "einstellungen" && "on"}" ${cur === "einstellungen" && html`aria-current="page"`} data-act="go" data-to="/einstellungen" title="Einstellungen" aria-label="Einstellungen${news ? `, ${news} neu` : ""}">${icon("mdi:cog")}${news ? html`<em aria-hidden="true">${news}</em>` : ""}</button></div></header>
      ${statusLine(ctx)}
      <main>${main}</main></div>`;
  }

  /** Etagen, getrennt nach Innen- und Außenbereich. Jeder Raum ist ein Fenster, das leuchtet, wenn dort Licht brennt. */
  _zones(ctx, floors, cur, room) {
    const zones = [["in", "Innenbereich", "mdi:home-variant-outline"], ["out", "Außenbereich", "mdi:tree-outline"]].map((z) => [...z, floors.filter((f) => f.zone === z[0])]).filter((z) => z[3].length);
    return html`<aside aria-label="Etagen">${zones.length > 1 ? html`<div class="seg zseg" role="radiogroup" aria-label="Bereich">${zones.map(([id, , , list]) => html`<button role="radio" aria-checked="${id === cur.zone ? "true" : "false"}" data-act="go" data-to="/etage/${encodeURIComponent((id === cur.zone ? cur : ground(list)).id)}">${id === "in" ? "Innen" : "Außen"}</button>`)}</div>` : ""}${zones.map(([id, label, ic, list]) => html`<section class="zone ${id === cur.zone && "cur"}" data-key="zone-${id}"><h2>${icon(ic)}${label}</h2><div class="stack">${list.map((f) => {
      const sel = f === cur;
      const wins = f.rooms.map((r) => ({ r, on: roomStatus(ctx.hass, r).lit.length > 0 }));
      const lit = wins.filter((w) => w.on).length;
      return html`<div class="fl ${sel && "on"}" data-key="${f.id}"><button class="fl-h" data-act="go" data-to="/etage/${encodeURIComponent(f.id)}" ${sel && html`aria-current="true"`}><span><strong>${f.name}</strong><small>${lit ? `Licht in ${plural(lit, "Raum", "Räumen")}` : plural(f.rooms.length, "Raum", "Räume")}</small></span><i class="minis" aria-hidden="true">${wins.map((w) => html`<i class="${w.on && "lit"}"></i>`)}</i></button>
        ${sel && room ? html`<div class="fl-rooms">${wins.map(({ r, on }) => html`<button class="${r === room && "cur"}" data-key="${r.id}" data-act="go" data-to="/raum/${encodeURIComponent(r.id)}"><i class="${on && "lit"}"></i>${r.name}</button>`)}</div>` : ""}</div>`;
    })}</div></section>`)}</aside>`;
  }

  _news(ctx) {
    const n = ctx.model.newCount;
    return ctx.admin && n ? html`<button class="news" data-act="go" data-to="/einstellungen/neu">${icon("mdi:new-box")}<span>${n === 1 ? "Etwas Neues" : `${n} neue Geräte oder Räume`} in Home Assistant gefunden</span><b>Ansehen</b></button>` : "";
  }

  _floor(ctx, floor) {
    if (!floor) return html`<div class="empty">${icon("mdi:floor-plan")}<h1>Keine Räume ausgewählt</h1><p>Wähle in den Einstellungen aus, welche Räume hier erscheinen.</p><button class="btn main" data-act="go" data-to="/einstellungen/raeume">Räume auswählen</button></div>`;
    const rooms = floor.rooms.map((r) => ({ r, s: roomStatus(ctx.hass, r) }));
    const lit = rooms.flatMap((x) => x.s.lit);
    const open = rooms.flatMap((x) => x.s.open);
    const line = [lit.length ? `${plural(lit.length, "Licht", "Lichter")} an` : "Alle Lichter aus", open.length && `${open.length} offen`].filter(Boolean).join(", ");
    return html`${this._news(ctx)}<header class="head"><div><h1>${floor.name}</h1><p>${line}</p></div>${lit.length ? html`<button class="btn" data-act="lights" data-ids="${lit.join(",")}" data-on="0">${icon("mdi:lightbulb-off-outline")}${floor.zone === "out" ? "Außenlicht aus" : "Etage dunkel"}</button>` : ""}</header>
      <div class="rooms">${rooms.map(({ r, s }) => html`<article class="room ${s.lit.length && "lit"}" data-key="${r.id}"><button class="room-go" data-act="go" data-to="/raum/${encodeURIComponent(r.id)}"><i class="bub">${icon(r.icon)}</i><strong>${r.name}</strong>
          <span class="facts">${this._facts(s) || (r.items.some((i) => i.show) ? "Alles ruhig" : "Keine Geräte ausgewählt")}</span>
          <span class="temp">${s.temp !== null ? html`${fmtNum(s.temp, 1)}°` : ""}${s.hum !== null ? html`<small>${fmtNum(s.hum)} %</small>` : ""}</span></button>
          ${s.lights.length ? html`<button class="lamp" aria-pressed="${s.lit.length ? "true" : "false"}" aria-label="Licht ${r.name} ${s.lit.length ? "aus" : "an"}" data-act="lights" data-ids="${(s.lit.length ? s.lit : s.lights).join(",")}" data-on="${s.lit.length ? "0" : "1"}">${icon(s.lit.length ? "mdi:lightbulb" : "mdi:lightbulb-outline")}</button>` : ""}</article>`)}</div>`;
  }

  _facts(s) {
    return [
      s.alarm.length && html`<b class="bad">Alarm</b>`, s.open.length && html`<b class="warn">${s.open.length} offen</b>`,
      s.lit.length && html`<b>${plural(s.lit.length, "Licht", "Lichter")} an</b>`, s.heating && html`<b>heizt</b>`, s.media && html`<b>Musik läuft</b>`, s.motion && html`<b>Bewegung</b>`,
    ].filter(Boolean).reduce((acc, x) => (acc ? html`${acc}${x}` : x), "");
  }

  _room(ctx, room, floor) {
    const s = roomStatus(ctx.hass, room);
    return html`<div class="strip"><button class="ib" data-act="go" data-to="/etage/${encodeURIComponent(floor.id)}" aria-label="Zurück zu ${floor.name}">${icon("mdi:arrow-left")}</button><div class="chips">${floor.rooms.map((r) => html`<button class="chip ${r === room && "on"}" data-act="go" data-to="/raum/${encodeURIComponent(r.id)}">${r.name}</button>`)}</div></div>
      <header class="head"><div><h1>${room.name}</h1><p>${[s.temp !== null && `${fmtNum(s.temp, 1)} °C`, s.hum !== null && `${fmtNum(s.hum)} % Luftfeuchte`, s.open.length && `${s.open.length} offen`].filter(Boolean).join(", ") || floor.name}</p></div>
        ${s.lights.length > 1 ? html`<button class="btn" data-act="lights" data-ids="${(s.lit.length ? s.lit : s.lights).join(",")}" data-on="${s.lit.length ? "0" : "1"}">${icon(s.lit.length ? "mdi:lightbulb-off-outline" : "mdi:lightbulb-on-outline")}${s.lit.length ? "Lichter aus" : "Lichter an"}</button>` : ""}</header>
      ${s.ids.length ? html`<div class="groups">${roomGroups(ctx, room, s.ids)}</div>` : html`<div class="empty">${icon("mdi:shape-plus-outline")}<h2>Noch keine Geräte in diesem Raum</h2><p>Wähle aus, was hier erscheinen soll.</p><button class="btn main" data-act="go" data-to="/einstellungen/geraete">Geräte auswählen</button></div>`}`;
  }

  // ---- Bedienung
  _bind() {
    const root = this.shadowRoot;
    root.addEventListener("click", (e) => {
      const el = e.target.closest?.("[data-act]");
      if (!el || el.disabled) return;
      if (el.dataset.act === "veil") { if (e.target === el) this._close(); return; }
      this._do(el.dataset.act, el.dataset);
    });
    root.addEventListener("change", (e) => {
      const el = e.target;
      if (el.dataset.change) {
        const p = this._change(el.dataset.change, el.dataset.id, el.value);
        // Abgelehnte Zahl: wieder den gespeicherten Wert zeigen.
        if (el.type === "number") p.then(() => setTimeout(() => { el.value = el.getAttribute("value"); }, 50));
      }
      if (el.dataset.slide) this._slide(el.dataset.slide, el.dataset.id, Number(el.value));
    });
    root.addEventListener("input", (e) => {
      const el = e.target;
      if (el.dataset.slide) el.style.setProperty("--v", `${el.value}%`);
      if (el.dataset.input === "search") { this.ui.search = el.value; this._later(); }
      if (el.dataset.input === "dialog-q") { this.ui.dialog.q = el.value; this._later(); }
    });
    root.addEventListener("keydown", (e) => { if (e.key === "Escape" && this.ui.dialog) this._close(); });
    // Defekte Bilder ausblenden; das nächste Bild macht sie wieder sichtbar.
    root.addEventListener("error", (e) => { if (e.target.nodeName === "IMG") e.target.classList.add("broken"); }, true);
    root.addEventListener("load", (e) => { if (e.target.nodeName === "IMG") e.target.classList.remove("broken"); }, true);

    // Diagramm: Werte zeigen beim Überfahren, Antippen und per Tastatur.
    const hover = (e) => {
      const b = e.target.closest?.("[data-bar]");
      const i = b ? Number(b.dataset.bar) : null;
      if (i !== this.ui.energy.hover) { this.ui.energy.hover = i; this._later(); }
    };
    root.addEventListener("pointerover", hover);
    root.addEventListener("focusin", hover);
    this.addEventListener("pointerleave", () => { if (this.ui.energy.hover !== null) { this.ui.energy.hover = null; this._later(); } });

    // Klimaverlauf: Die Stelle unter dem Zeiger bestimmt den Wert, Pfeiltasten gehen schrittweise.
    const point = (k, i) => {
      const h = this.ui.climate.hover;
      if ((h?.k ?? null) === k && (h?.i ?? null) === i) return;
      this.ui.climate.hover = k === null ? null : { k, i };
      this._later();
    };
    const track = (e) => {
      const el = e.target.closest?.("[data-line]");
      if (!el) return point(null, null);
      const r = el.getBoundingClientRect();
      const n = Number(el.dataset.n);
      point(el.dataset.line, Math.min(n - 1, Math.max(0, Math.floor(((e.clientX - r.left) / r.width) * n))));
    };
    for (const t of ["pointerover", "pointermove", "pointerdown"]) root.addEventListener(t, track);
    this.addEventListener("pointerleave", () => point(null, null));
    root.addEventListener("focusout", (e) => { if (e.target.dataset?.line) point(null, null); });
    root.addEventListener("keydown", (e) => {
      const el = e.target;
      if (!el.dataset?.line || !["ArrowLeft", "ArrowRight"].includes(e.key)) return;
      e.preventDefault();
      const n = Number(el.dataset.n);
      const h = this.ui.climate.hover;
      const i = h?.k === el.dataset.line ? h.i + (e.key === "ArrowLeft" ? -1 : 1) : n - 1;
      point(el.dataset.line, Math.min(n - 1, Math.max(0, i)));
    });

    // Regler festhalten, Karte ziehen und mit zwei Fingern zoomen.
    const ptr = new Map();
    let slider = null;
    const box = (e) => (e.target.closest?.("[data-act]") ? null : e.target.closest?.("[data-map]"));
    const dist = () => { const [a, b] = [...ptr.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
    root.addEventListener("pointerdown", (e) => {
      if (e.target.dataset?.slide) { slider = e.target; slider.dragging = true; return; }
      const m = box(e);
      if (!m) return;
      m.setPointerCapture(e.pointerId);
      ptr.set(e.pointerId, { x: e.clientX, y: e.clientY });
    });
    root.addEventListener("pointermove", (e) => {
      const p = ptr.get(e.pointerId);
      if (!p) return;
      const before = ptr.size === 2 ? dist() : 0;
      const n = ptr.size;
      this.ui.map.x += (e.clientX - p.x) / n;
      this.ui.map.y += (e.clientY - p.y) / n;
      p.x = e.clientX;
      p.y = e.clientY;
      if (before) this._zoom(dist() / before);
      else this._later();
    });
    const up = (e) => { ptr.delete(e.pointerId); if (slider) { slider.dragging = false; slider = null; } };
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    root.addEventListener("wheel", (e) => { if (e.target.closest?.("[data-map]")) { e.preventDefault(); this._zoom(e.deltaY < 0 ? 1.12 : 0.89); } }, { passive: false });
  }

  _zoom(f) {
    const m = this.ui.map;
    const z = f ? Math.min(6, Math.max(1, m.z * f)) : 1;
    const k = z / m.z;
    this.ui.map = z === 1 ? { z: 1, x: 0, y: 0 } : { z, x: m.x * k, y: m.y * k };
    this._later();
  }

  _go(path) {
    if (path === this._path) return;
    history.pushState(null, "", `${this._route?.prefix ?? "/raumwerk"}${path}`);
    window.dispatchEvent(new CustomEvent("location-changed", { detail: { replace: false } }));
  }
  _fire(type, detail) { this.dispatchEvent(new CustomEvent(type, { detail, bubbles: true, composed: true })); }
  _close() { this.ui.dialog = null; this._later(); }
  _toast(text) {
    this.ui.toast = text;
    this._later();
    clearTimeout(this._toastT);
    this._toastT = setTimeout(() => { this.ui.toast = ""; this._later(); }, 4500);
  }
  _call(domain, service, data) {
    return Promise.resolve(this._hass.callService(domain, service, data)).then(() => true, (e) => { this._toast(`Das hat nicht geklappt: ${e?.message || "unbekannter Fehler"}`); return false; });
  }

  /** Entscheidungen speichern. Zwei Bildschirme stören sich nicht: Es gehen nur geänderte Schlüssel auf die Reise. */
  async _save(changes) {
    this.ui.busy = true;
    this._later();
    try {
      await this._hass.callWS({ type: "raumwerk/update", changes });
      // Sofort anwenden; die Bestätigung über das Abo bringt denselben Stand.
      const cfg = { ...this._cfg };
      for (const s of SECTIONS) if (changes[s]) {
        cfg[s] = { ...cfg[s] };
        for (const [k, v] of Object.entries(changes[s])) if (v === null) delete cfg[s][k]; else cfg[s][k] = v;
      }
      this._cfg = cfg;
      return true;
    } catch (e) {
      this._toast(`Nicht gespeichert: ${e?.message || "keine Verbindung"}`);
      return false;
    } finally {
      this.ui.busy = false;
      this._later();
    }
  }

  _needVacuum(ctx, arg) {
    const vac = ctx.model.vacuums.find((v) => v.id === arg) || ctx.model.vacuums[0];
    if (!vac || vac.id === this._vacLoaded) return;
    this._vacLoaded = vac.id;
    this.ui.picked = [];
    this.ui.map = { z: 1, x: 0, y: 0 };
    loadVacuum(ctx, vac.id, vac.item.deviceId).then((info) => { this.ui.vac = { ...this.ui.vac, [vac.id]: info }; this._later(); });
  }

  _slide(kind, id, v) {
    if (kind === "light") this._call("light", "turn_on", { entity_id: id, brightness_pct: Math.max(1, v) });
    if (kind === "fan") this._call("fan", "set_percentage", { entity_id: id, percentage: v });
    if (kind === "cover") this._call("cover", "set_cover_position", { entity_id: id, position: v });
    if (kind === "volume") this._call("media_player", "volume_set", { entity_id: id, volume_level: v / 100 });
  }

  async _change(what, id, value) {
    const ctx = this._ctx();
    const it = ctx.model.items.get(id);
    const dlg = this.ui.dialog;
    if (what === "select") this._call("select", "select_option", { entity_id: id, option: value });
    if (what === "en-role") await this._save({ energy: { [id]: value || null } });
    if (what === "person-name") await this._save({ head: { people: helperPeople(this._cfg).map((p) => (p.id === id ? { id, name: value.trim() } : p)) } });
    if (what === "cl-limit") {
      const r = limitChange(ctx, id, value);
      if (r.error) this._toast(r.error); else await this._save(r.changes);
    }
    if (what === "cl-mode") await this._save(roomModeChange(ctx, id, value));
    if (what === "weather") await this._save({ head: { weather: value || null } });
    if (what === "place" || (what === "new-place" && value)) {
      const area = value && value !== "_page" ? value : null;
      if (this._setup()) {
        this.ui.draft.place[id] = area;
        this.ui.draft.devices[id] = { ...choice(ctx, it), show: !!value };
      } else {
        const changes = { devices: { [id]: { ...choice(ctx, it), show: !!value } }, place: { [id]: area } };
        if (area) changes.rooms = { [area]: true };
        if (await this._save(changes) && area) this._toast(`${it.name} ist jetzt im Raum ${ctx.model.rooms.get(area).name}.`);
      }
    }
    if (dlg && what === "tpl-time") dlg.time = value || dlg.time;
    if (dlg && what === "tpl-from") dlg.from = value || dlg.from;
    if (dlg && what === "tpl-to") dlg.to = value || dlg.to;
    if (dlg && what === "tpl-helper") { dlg.helper = value; dlg.toState = "on"; }
    if (dlg && what === "tpl-to-state") dlg.toState = value;
    if (dlg && what === "tpl-cond") dlg.conds = { ...dlg.conds, [id]: value };
    if (dlg && what === "tpl-wait") dlg.wait = Number(value);
    this._later();
  }

  /** Ein Haken an einem Gerät: im Assistenten Entwurf, in den Einstellungen sofort gespeichert. */
  _decide(changes) {
    if (!this._setup()) return this._save(changes);
    for (const s of ["rooms", "devices"]) Object.assign(this.ui.draft[s], changes[s] || {});
    this._later();
    return true;
  }

  async _do(act, d) {
    const ctx = this._ctx();
    const { ui } = this;
    const { model, hass } = ctx;
    const { id } = d;
    const it = model.items.get(id);
    const on = d.on === "1";
    const dlg = ui.dialog;
    const flip = (list, x) => (list.includes(x) ? list.filter((y) => y !== x) : [...list, x]);
    switch (act) {
      case "go": ui.dialog = null; this._go(d.to); break;
      case "ha": history.pushState(null, "", d.to); window.dispatchEvent(new CustomEvent("location-changed", { detail: { replace: false } })); break;
      case "menu": this._fire("hass-toggle-menu"); break;
      case "more": ui.dialog = null; this._fire("hass-more-info", { entityId: id }); break;
      case "svc": ui.armed = null; this._call(domainOf(id), d.svc, { entity_id: id }); break;
      case "arm":
        ui.armed = id;
        clearTimeout(this._armT);
        this._armT = setTimeout(() => { ui.armed = null; this._later(); }, 5000);
        break;
      case "lights": this._call("light", on ? "turn_on" : "turn_off", { entity_id: d.ids.split(",") }); break;
      case "hvac": this._call("climate", "set_hvac_mode", { entity_id: id, hvac_mode: d.mode }); break;
      case "temp": {
        // Mehrere Tipps sammeln, dann einmal senden.
        const a = hass.states[id].attributes;
        const v = Math.min(a.max_temp ?? 30, Math.max(a.min_temp ?? 5, (ui.temps[id] ?? num(a.temperature)) + Number(d.d)));
        ui.temps[id] = Math.round(v * 10) / 10;
        this._tempT ||= {};
        clearTimeout(this._tempT[id]);
        this._tempT[id] = setTimeout(async () => {
          const target = ui.temps[id];
          await this._call("climate", "set_temperature", { entity_id: id, temperature: target });
          this._tempT[id] = setTimeout(() => { delete ui.temps[id]; this._later(); }, 2000);
        }, 700);
        break;
      }
      // Auswahl von Räumen und Geräten
      case "room-pick": await this._decide({ rooms: { [id]: !roomChoice(ctx, model.rooms.get(id)) } }); break;
      case "floor-all": await this._decide({ rooms: Object.fromEntries(model.floors.find((f) => f.id === id).all.map((r) => [r.id, on])) }); break;
      case "room-set": await this._save({ rooms: { [id]: on } }); break;
      case "dev": { const c = choice(ctx, it); await this._decide({ devices: { [id]: { show: !c.show, ent: c.ent } } }); break; }
      case "dev-all": await this._decide({ devices: Object.fromEntries(model.rooms.get(id).items.map((x) => [x.key, { show: on, ent: choice(ctx, x).ent }])) }); break;
      case "ent": {
        const c = choice(ctx, it);
        const ent = { ...c.ent, [d.ent]: !shownEntities(it, c.ent).includes(d.ent) };
        // Ein neues Gerät bleibt bis zu „Aufnehmen“ unentschieden: nur den Entwurf ändern.
        if (!it.known) { ui.draft.devices[id] = { show: c.show, ent }; break; }
        await this._decide({ devices: { [id]: { show: c.show, ent } } });
        break;
      }
      case "expand": ui.open = ui.open === id ? null : id; break;
      case "new": case "new-all": {
        const list = act === "new" ? [it] : model.newItems.filter((x) => (x.area || "") === id);
        const changes = { devices: Object.fromEntries(list.map((x) => [x.key, { show: on, ent: choice(ctx, x).ent }])) };
        if (on && list[0].area) changes.rooms = { [list[0].area]: true };
        if (!(await this._save(changes))) break;
        for (const x of list) delete ui.draft.devices[x.key];
        this._toast(on ? `${plural(list.length, "Gerät", "Geräte")} aufgenommen.` : `${plural(list.length, "Gerät", "Geräte")} ausgeblendet. Unter „Geräte“ kannst du das ändern.`);
        break;
      }
      case "clean": if (await this._save({ devices: Object.fromEntries(model.goneKeys.map((k) => [k, null])), place: Object.fromEntries(model.goneKeys.map((k) => [k, null])) })) this._toast("Aufgeräumt."); break;
      // Assistent
      case "step": ui.step = d.to; ui.open = null; this._top = true; break;
      case "wizard-start": ui.wizard = true; ui.step = "rooms"; ui.draft = emptyDraft(); this._top = true; break;
      case "wizard-cancel": ui.wizard = false; ui.draft = emptyDraft(); break;
      case "wizard-next": {
        const steps = wizardSteps(ctx);
        const s = steps.find((x) => x.id === ui.step) || steps[0];
        if (!(await this._save(wizardChanges(ctx, s)))) return;
        ui.open = null;
        this._top = true;
        if (s.id === "done") { ui.wizard = false; ui.step = "rooms"; ui.draft = emptyDraft(); this._go("/"); break; }
        const now = wizardSteps(this._ctx());
        ui.step = now[now.findIndex((x) => x.id === s.id) + 1].id;
        break;
      }
      case "zone":
        if (this._setup()) ui.draft.zones[id] = d.v; else await this._save({ zones: { [id]: d.v } });
        break;
      // Energie
      case "range": if (ui.energy.range !== id) { ui.energy.range = id; ui.energy.hover = null; this._loadPrefs(); } break;
      case "en-table": ui.energy.table = !ui.energy.table; ui.energy.hover = null; break;
      case "en-show": await this._save({ energy: { show: this._cfg.energy.show === false } }); break;
      case "en-invert": await this._save({ energy: { [`${id}_invert`]: !this._cfg.energy[`${id}_invert`] } }); break;
      case "en-consumer": await this._save({ energy: { consumers: flip(consumers(ctx).map((c) => c.id), id) } }); break;
      // Sicherheit
      case "sec-show": await this._save({ security: { show: this._cfg.security.show === false } }); break;
      case "sec-mode": await this._save({ security: { mode: id } }); break;
      case "sec-cam": await this._save({ security: { cameras: flip(cameras(ctx), id) } }); break;
      // Klima
      case "cl-show": await this._save({ climate: { show: !climateOn(this._cfg) } }); break;
      case "cl-reset": await this._save({ climate: { temp: null, hum: null } }); break;
      case "cl-range": ui.climate.range = id; ui.climate.hover = null; break;
      case "cl-floor": local.set("climate-floor", id); ui.climate.hover = null; break;
      case "cl-table": ui.climate.table = !ui.climate.table; ui.climate.hover = null; break;
      case "presence": await this._save({ head: { presence: id === "helper" ? "helper" : null } }); break;
      case "person": {
        const list = helperPeople(this._cfg);
        await this._save({ head: { people: list.some((p) => p.id === id) ? list.filter((p) => p.id !== id) : [...list, { id, name: "" }] } });
        break;
      }
      // Statuszeile: Die erste Änderung macht aus dem Vorschlag eine eigene Liste.
      case "st-add": await this._save({ head: { status: [...statusKeys(ctx), id] } }); break;
      case "st-del": await this._save({ head: { status: statusKeys(ctx).filter((k) => k !== id) } }); break;
      case "st-move": {
        const l = [...statusKeys(ctx)];
        const i = l.indexOf(id);
        const j = i + Number(d.d);
        if (i < 0 || j < 0 || j >= l.length) break;
        [l[i], l[j]] = [l[j], l[i]];
        await this._save({ head: { status: l } });
        break;
      }
      case "st-reset": await this._save({ head: { status: null } }); break;
      case "theme": local.set("theme", id); this._last = null; break;
      // Saugroboter
      case "vac": this._call("vacuum", d.svc, { entity_id: id }); break;
      case "vac-rooms": if (await this._call("vacuum", "clean_area", { entity_id: id, cleaning_area_id: ui.picked })) ui.picked = []; break;
      case "fan-speed": this._call("vacuum", "set_fan_speed", { entity_id: id, fan_speed: d.v }); break;
      case "pick-area": ui.picked = flip(ui.picked, id); break;
      case "pick-clear": ui.picked = []; break;
      case "zoom": this._zoom(Number(d.d)); return;
      case "run": {
        ui.armed = null;
        const dom = domainOf(id);
        const ok = await this._call(dom, dom === "automation" ? "trigger" : dom.endsWith("button") ? "press" : "turn_on", { entity_id: id });
        if (ok) this._toast("Gestartet.");
        break;
      }
      case "dialog":
        ui.dialog = { type: d.type, id, q: "", sel: d.type === "autos" ? chosenAutos(ctx, id, ui.vac[id]) : d.type === "helpers" ? savedHelpers(ctx, id) : d.type === "batteries" ? batteryPick(ctx) : [], kind: "", days: ["mon", "tue", "wed", "thu", "fri"], time: "10:00", from: "08:00", to: "20:00", wait: 10, rooms: [], conds: {}, helper: "", toState: "on" };
        this._later();
        setTimeout(() => this.shadowRoot.querySelector(".dialog")?.focus(), 60);
        break;
      case "close": this._close(); break;
      case "map-set": if (await this._save({ vac: { [dlg.id]: { ...this._cfg.vac[dlg.id], map: id } } })) this._close(); break;
      case "auto-pick": dlg.sel = flip(dlg.sel, id); break;
      case "autos-save": if (await this._save({ vac: { [dlg.id]: { ...this._cfg.vac[dlg.id], autos: dlg.sel } } })) this._close(); break;
      case "batteries-save": if (await this._save({ head: { batteries: batteryChanges(ctx, dlg.sel) } })) this._close(); break;
      case "helpers-save": if (await this._save({ vac: { [dlg.id]: { ...this._cfg.vac[dlg.id], helpers: dlg.sel } } })) this._close(); break;
      case "vac-show": await this._save({ vac: { show: !vacuumOn(this._cfg) } }); break;
      case "tpl": dlg.kind = id; if (id === "helper") dlg.helper ||= helpersOf(ctx, dlg.id)[0]; break;
      case "tpl-day": dlg.days = flip(dlg.days, id); break;
      case "tpl-room": dlg.rooms = flip(dlg.rooms, id); break;
      case "tpl-save": await this._createAutomation(ctx, dlg); break;
      default:
    }
    this._later();
  }

  async _createAutomation(ctx, dlg) {
    const name = ctx.model.vacuums.find((v) => v.id === dlg.id)?.item.name || "Saugroboter";
    const key = String(Date.now());
    const before = chosenAutos(ctx, dlg.id, this.ui.vac[dlg.id]);
    this.ui.busy = true;
    this._later();
    try {
      await this._hass.callApi("POST", `config/automation/config/${key}`, buildAutomation({ ...dlg, helperName: this._hass.states[dlg.helper]?.attributes.friendly_name || dlg.helper }, name));
    } catch (e) {
      this._toast(`Automation nicht angelegt: ${e?.body?.message || e?.message || "unbekannter Fehler"}`);
      return;
    } finally {
      this.ui.busy = false;
    }
    this._close();
    // Home Assistant lädt die Automation nach; erst dann steht ihre Entitäts-ID fest.
    for (let i = 0; i < 20; i++) {
      const eid = Object.keys(this._hass.states).find((x) => x.startsWith("automation.") && this._hass.states[x].attributes.id === key);
      if (eid) {
        if (await this._save({ vac: { [dlg.id]: { ...this._cfg.vac[dlg.id], autos: [...before, eid] } } })) this._toast("Automation angelegt und aktiv.");
        return;
      }
      await new Promise((r) => setTimeout(r, 400));
    }
    this._toast("Angelegt, aber noch nicht geladen. Du findest sie gleich unter „Auswählen“.");
  }
}

if (!customElements.get("raumwerk-panel")) customElements.define("raumwerk-panel", RaumwerkPanel);
