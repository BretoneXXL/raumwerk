// Kleine Werkzeuge: sicheres HTML, sparsames Aktualisieren des DOM, Formatierung.

class Raw {
  constructor(s) { this.s = s; }
  toString() { return this.s; }
}

const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const put = (v) => {
  if (v === null || v === undefined || v === false || v === true) return "";
  if (Array.isArray(v)) return v.map(put).join("");
  return v instanceof Raw ? v.s : String(v).replace(/[&<>"']/g, (c) => ESC[c]);
};

/** Template-Tag: Alle eingesetzten Werte werden maskiert, außer sie kommen selbst aus html``. */
export const html = (parts, ...vals) => new Raw(parts.reduce((s, p, i) => s + p + (i < vals.length ? put(vals[i]) : ""), ""));

export const icon = (name) => html`<ha-icon icon="${name}"></ha-icon>`;

/** Bringt `parent` auf den Stand von `next`, ohne vorhandene Elemente (Bilder, Eingaben) neu zu bauen. */
export function morph(parent, next) {
  const keyed = new Map();
  for (const c of parent.children) if (c.dataset.key) keyed.set(c.dataset.key, c);
  let cur = parent.firstChild;
  for (const n of [...next.childNodes]) {
    const key = n.dataset?.key;
    let match = null;
    if (key) {
      match = keyed.get(key) || null;
      keyed.delete(key);
    } else if (cur && !cur.dataset?.key && cur.nodeName === n.nodeName) match = cur;
    if (!match || match.nodeName !== n.nodeName) {
      parent.insertBefore(n, cur);
      continue;
    }
    if (match === cur) cur = cur.nextSibling;
    else parent.insertBefore(match, cur);
    patch(match, n);
  }
  while (cur) {
    const gone = cur;
    cur = cur.nextSibling;
    gone.remove();
  }
}

function patch(el, n) {
  if (el.nodeType !== 1) {
    if (el.nodeValue !== n.nodeValue) el.nodeValue = n.nodeValue;
    return;
  }
  for (const a of [...el.attributes]) if (!n.hasAttribute(a.name) && !(el.nodeName === "IMG" && a.name === "class")) {
    el.removeAttribute(a.name);
    if (a.name === "checked") el.checked = false;
  }
  for (const a of n.attributes) {
    if (el.getAttribute(a.name) === a.value) continue;
    // Einen Regler, der gerade gezogen wird, nicht unter dem Finger wegschieben.
    if (el.dragging && (a.name === "value" || a.name === "style")) continue;
    el.setAttribute(a.name, a.value);
    if (a.name === "value") el.value = a.value;
    if (a.name === "checked") el.checked = true;
  }
  if (el.nodeName === "SELECT") {
    morph(el, n);
    const sel = [...el.options].find((o) => o.hasAttribute("selected"));
    if (sel) el.value = sel.value;
    return;
  }
  morph(el, n);
}

/** Hängt einen Zeitstempel an Bildadressen, damit der Browser ein neues Bild holt. */
export const stamped = (url, stamp) => (/^(data|blob):/.test(url) ? url : `${url}${url.includes("?") ? "&" : "?"}rw=${stamp}`);

export const domainOf = (id) => id.slice(0, id.indexOf("."));
export const num = (v) => (v === null || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));
export const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
export const dead = (st) => !st || st.state === "unavailable" || st.state === "unknown";

export function fmtNum(v, digits = 0) {
  return v.toLocaleString("de-DE", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

export function stateText(hass, st) {
  if (!st) return "–";
  return hass.formatEntityState ? hass.formatEntityState(st) : [st.state, st.attributes.unit_of_measurement].filter(Boolean).join(" ");
}

export function attrText(hass, st, attr, value) {
  return hass.formatEntityAttributeValue?.(st, attr, value) || String(value);
}

/** „Wohnzimmer Stehlampe“ heißt im Wohnzimmer nur „Stehlampe“. */
export function shortName(name, ...prefixes) {
  for (const p of prefixes) {
    if (p && name.toLowerCase().startsWith(p.toLowerCase())) {
      const rest = name.slice(p.length).replace(/^[\s\-–:,]+/, "");
      if (rest && /^[\s\-–:,]/.test(name.slice(p.length))) return rest;
    }
  }
  return name;
}

export function ago(iso) {
  if (!iso) return "noch nie";
  const min = Math.round((Date.now() - new Date(iso)) / 60000);
  if (min < 1) return "gerade eben";
  if (min < 60) return `vor ${min} Min.`;
  if (min < 1440) return `vor ${Math.round(min / 60)} Std.`;
  return `vor ${plural(Math.round(min / 1440), "Tag", "Tagen")}`;
}

/** Eigene kleine Merkhilfen dieses Geräts; ohne localStorage (privater Modus) einfach ohne Gedächtnis. */
export const local = {
  get(k) { try { return localStorage.getItem(`raumwerk.${k}`); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(`raumwerk.${k}`, v); } catch { /* egal */ } },
};
