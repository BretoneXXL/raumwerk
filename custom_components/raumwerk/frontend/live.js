// <raumwerk-live camera="camera.x">: Livebild ohne Zusatzbibliothek. Versucht WebRTC, dann HLS, dann MJPEG;
// klappt nichts davon, bleiben Standbilder. Verbindet nur, solange das Bild wirklich zu sehen ist.
import { stamped, dead } from "./util.js";

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
/** Browser erlauben je Server oft nur sechs Verbindungen. MJPEG belegt je Kamera eine dauerhaft. */
const MJPEG_MAX = 3;
let mjpeg = 0;

/** Wartet auf das erste laufende Bild; bricht nach `ms` oder über `signal` ab. */
function firstFrame(video, ms, signal) {
  return new Promise((ok, no) => {
    const done = (f, x) => { clearTimeout(t); video.removeEventListener("playing", good); video.removeEventListener("error", bad); signal.removeEventListener("abort", bad); f(x); };
    const good = () => done(ok);
    const bad = () => done(no, new Error("kein Bild"));
    const t = setTimeout(bad, ms);
    video.addEventListener("playing", good);
    video.addEventListener("error", bad);
    signal.addEventListener("abort", bad);
    video.play?.()?.catch(() => {});
  });
}

class Live extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" }).innerHTML = `<style>:host{display:block;position:relative;width:100%;height:100%}img,video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}[hidden]{display:none}
i{position:absolute;left:10px;top:10px;font:600 13px/1 system-ui,sans-serif;color:#fff;background:rgb(12 15 19/.72);padding:6px 10px;border-radius:12px}i.on:before{content:"";display:inline-block;width:8px;height:8px;border-radius:50%;background:#ff5a4d;margin-right:6px}</style><img alt=""><video muted autoplay playsinline hidden></video><i></i>`;
    this._img = this.shadowRoot.querySelector("img");
    this._video = this.shadowRoot.querySelector("video");
    this._video.muted = true;
    this._tag = this.shadowRoot.querySelector("i");
    this._img.addEventListener("error", () => { this._img.hidden = true; });
    this._img.addEventListener("load", () => { this._img.hidden = false; });
    this._check = () => this._update();
  }
  set hass(h) { this._hass = h; this._update(); }

  connectedCallback() {
    this._eye = new IntersectionObserver((l) => { this._seen = l[l.length - 1].isIntersecting; this._update(); }, { rootMargin: "80px" });
    this._eye.observe(this);
    document.addEventListener("visibilitychange", this._check);
  }
  disconnectedCallback() {
    this._eye?.disconnect();
    document.removeEventListener("visibilitychange", this._check);
    this._seen = false;
    this._stop();
  }

  get _id() { return this.getAttribute("camera"); }
  get _state() { return this._hass?.states[this._id]; }

  _update() {
    const want = this.isConnected && this._seen && !document.hidden && !dead(this._state);
    if (want && !this._run) this._start();
    // Beim Scrollen nicht sofort trennen: Ein neuer Aufbau dauert länger als kurz weiterlaufen.
    if (!want && this._run && !this._later) this._later = setTimeout(() => this._stop(), 4000);
    if (want && this._later) { clearTimeout(this._later); this._later = null; }
  }

  _stop() {
    clearTimeout(this._later);
    this._later = null;
    this._run?.abort();
    this._run = null;
  }

  _label(text, on) { this._tag.textContent = text; this._tag.className = on ? "on" : ""; }
  _still() { const p = this._state?.attributes.entity_picture; if (p) this._img.src = stamped(this._url(p), Date.now()); }
  _url(p) { return this._hass.hassUrl && !/^(https?:|data:|blob:)/.test(p) ? this._hass.hassUrl(p) : p; }

  async _start() {
    const run = (this._run = new AbortController());
    const { signal } = run;
    this._still();
    this._label("Verbindet …");
    let types = [];
    try { types = (await this._hass.callWS({ type: "camera/capabilities", entity_id: this._id })).frontend_stream_types || []; } catch { /* dann eben ohne Video */ }
    const ways = [
      types.includes("web_rtc") && window.RTCPeerConnection && this._webrtc,
      types.includes("hls") && this._video.canPlayType("application/vnd.apple.mpegurl") && this._hls,
      this._mjpeg,
    ].filter(Boolean);
    for (const way of ways) {
      if (signal.aborted) return;
      // Jeder Versuch räumt für sich auf, damit nie zwei Verbindungen nebeneinander laufen.
      const one = new AbortController();
      const end = () => one.abort();
      signal.addEventListener("abort", end);
      try {
        // Als Objekt, denn ein zurückgegebenes Promise würde await gleich mit abwarten.
        const { lost } = await way.call(this, one.signal);
        if (signal.aborted) return;
        this._label("Live", true);
        // Bricht ein laufendes Bild ab, nach kurzer Pause neu verbinden.
        lost.then(async () => {
          if (signal.aborted) return;
          this._stop();
          this._still();
          this._label("Verbindet …");
          await wait(5000);
          this._update();
        });
        return;
      } catch { end(); signal.removeEventListener("abort", end); }
    }
    if (signal.aborted) return;
    this._label("Standbild");
    this._still();
    const t = setInterval(() => this._still(), 5000);
    signal.addEventListener("abort", () => clearInterval(t));
  }

  _show(on) { this._video.hidden = !on; }
  _clear() { this._video.pause(); this._video.srcObject = null; this._video.removeAttribute("src"); this._video.load(); this._show(false); }

  async _webrtc(signal) {
    const id = this._id;
    const ws = this._hass.connection;
    const conf = await this._hass.callWS({ type: "camera/webrtc/get_client_config", entity_id: id });
    if (signal.aborted) throw new Error("abgebrochen");
    const pc = new RTCPeerConnection(conf.configuration);
    let unsub;
    signal.addEventListener("abort", () => { pc.close(); unsub?.then((f) => f?.()).catch(() => {}); this._clear(); });
    if (conf.dataChannel) pc.createDataChannel(conf.dataChannel);
    const stream = new MediaStream();
    pc.ontrack = (e) => { stream.addTrack(e.track); if (this._video.srcObject !== stream) this._video.srcObject = stream; };
    pc.addTransceiver("audio", { direction: "recvonly" });
    pc.addTransceiver("video", { direction: "recvonly" });

    let session = null;
    const early = [];
    const send = (c) => this._hass.callWS({ type: "camera/webrtc/candidate", entity_id: id, session_id: session, candidate: c }).catch(() => {});
    pc.onicecandidate = (e) => { if (e.candidate?.candidate) { const c = e.candidate.toJSON(); if (session) send(c); else early.push(c); } };
    let gone;
    const lost = new Promise((r) => { gone = r; });
    const failed = new Promise((_, no) => {
      pc.oniceconnectionstatechange = () => { if (pc.iceConnectionState === "failed") { gone(); no(new Error("keine Verbindung")); } };
      const answered = async (m) => {
        if (signal.aborted) return;
        if (m.type === "session") { session = m.session_id; early.splice(0).forEach(send); }
        if (m.type === "answer") await pc.setRemoteDescription({ type: "answer", sdp: m.answer });
        if (m.type === "candidate") await pc.addIceCandidate(m.candidate.sdpMid || m.candidate.sdpMLineIndex != null ? m.candidate : { candidate: m.candidate.candidate, sdpMid: "0" }).catch(() => {});
        if (m.type === "error") { gone(); no(new Error(m.message)); }
      };
      (async () => {
        await pc.setLocalDescription(await pc.createOffer());
        if (signal.aborted) return;
        unsub = ws.subscribeMessage((m) => answered(m).catch(no), { type: "camera/webrtc/offer", entity_id: id, offer: pc.localDescription.sdp }, { resubscribe: false });
        await unsub;
      })().catch(no);
    });
    failed.catch(() => {});
    await Promise.race([firstFrame(this._video, 20000, signal), failed]);
    this._show(true);
    return { lost };
  }

  async _hls(signal) {
    const { url } = await this._hass.callWS({ type: "camera/stream", entity_id: this._id });
    if (signal.aborted) throw new Error("abgebrochen");
    signal.addEventListener("abort", () => this._clear());
    this._video.src = this._url(url);
    await firstFrame(this._video, 25000, signal);
    this._show(true);
    return { lost: new Promise((r) => { for (const ev of ["error", "ended"]) this._video.addEventListener(ev, r, { once: true, signal }); }) };
  }

  async _mjpeg(signal) {
    const token = this._state?.attributes.access_token;
    if (!token || mjpeg >= MJPEG_MAX) throw new Error("kein MJPEG");
    mjpeg++;
    const probe = this._img;
    signal.addEventListener("abort", () => { mjpeg--; probe.src = "data:,"; this._still(); });
    await new Promise((ok, no) => {
      const t = setTimeout(no, 15000);
      probe.addEventListener("load", () => { clearTimeout(t); ok(); }, { once: true, signal });
      probe.addEventListener("error", () => { clearTimeout(t); no(new Error("kein MJPEG")); }, { once: true, signal });
      signal.addEventListener("abort", () => { clearTimeout(t); no(new Error("abgebrochen")); });
      probe.src = this._url(`/api/camera_proxy_stream/${this._id}?token=${token}`);
    });
    return { lost: new Promise((r) => { probe.addEventListener("error", r, { once: true, signal }); }) };
  }
}
if (!customElements.get("raumwerk-live")) customElements.define("raumwerk-live", Live);
