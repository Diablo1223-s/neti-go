import { firebaseConfig, ALLOWED_DOMAIN, YANDEX_MAPS_KEY } from "./config.js";
import { PLACES, CAMPUS } from "./places.js";

/* ---------- справочники ---------- */
const CATS = {
  sport: ["Спорт", "волейбол, футбол, пробежки"],
  board: ["Настолки", "игры в общежитии и коворкинге"],
  proj:  ["Проекты", "хакатоны, кейсы, команды"],
  walk:  ["Прогулки", "город, парки, экскурсии"],
  study: ["Учёба", "подготовка к сессии, разбор задач"],
  other: ["Другое", "своя тема встречи"]
};
const DAY = 864e5, GRACE = 3 * 36e5;
const LIVE = Boolean(firebaseConfig.apiKey);
const domRe = new RegExp("^[^\\s@]+@([a-z0-9-]+\\.)*" + ALLOWED_DOMAIN.replace(/\./g, "\\.") + "$", "i");

/* ---------- утилиты ---------- */
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const $ = s => document.querySelector(s);
const app = $("#app"), layer = $("#layer");
const initials = n => (String(n || "?").trim().split(/\s+/).map(w => w[0]).join("").slice(0, 2) || "?");
const plural = (n, a, b, c) => { const m = n % 10, h = n % 100; return m === 1 && h !== 11 ? a : m >= 2 && m <= 4 && (h < 12 || h > 14) ? b : c; };
function nextAt(e) { let t = e.startAt; if (e.repeat === "weekly") { const lim = Date.now() - GRACE; while (t < lim) t += 7 * DAY; } return t; }
const isActive = e => nextAt(e) >= Date.now() - GRACE;
function when(t) {
  const d = new Date(t), n = new Date();
  const diff = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - new Date(n.getFullYear(), n.getMonth(), n.getDate())) / DAY);
  const hm = d.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
  const day = diff === 0 ? "Сегодня" : diff === 1 ? "Завтра" : d.toLocaleDateString("ru-RU", { weekday: "short", day: "numeric", month: "short" });
  return day + " · " + hm;
}
const repText = e => e.repeat === "weekly" ? "Каждую неделю, " + new Date(e.startAt).toLocaleDateString("ru-RU", { weekday: "long" }) : "Один раз";
const placeOf = id => PLACES.find(p => p.id === id);
const where = e => e.placeName + (e.room ? ", " + e.room : "");
const llOf = e => e.placeId === "custom" ? (e.lat != null ? [e.lat, e.lng] : null) : placeOf(e.placeId)?.ll;
const placeQuery = p => p.nogeo ? "НГТУ " + p.name : p.addr;
const gis = (addr, ll) => ll ? `https://2gis.ru/novosibirsk/geo/${ll[1]},${ll[0]}` : `https://2gis.ru/novosibirsk/search/${encodeURIComponent(addr)}`;
const yan = (addr, ll) => ll ? `https://yandex.ru/maps/65/novosibirsk/?pt=${ll[1]},${ll[0]}&z=17&l=map` : `https://yandex.ru/maps/65/novosibirsk/?text=${encodeURIComponent("Новосибирск, " + addr)}`;
const logo = n => `<svg width="${n}" height="${n}" viewBox="0 0 100 100" aria-hidden="true"><polygon points="0,0 100,0 75,25 25,25" fill="#7B1731"/><polygon points="0,0 25,25 25,75 0,100" fill="#D91E3B"/><polygon points="100,0 100,100 75,75 75,25" fill="#0E5D3D"/><polygon points="0,100 25,75 75,75 100,100" fill="#1EBB74"/></svg>`;
function toast(t) { const d = document.createElement("div"); d.className = "toast"; d.textContent = t; layer.appendChild(d); setTimeout(() => d.remove(), 2600); }
function sheet(html) { closeSheet(); const d = document.createElement("div"); d.className = "dim"; d.dataset.a = "close"; d.innerHTML = `<div class="sheet">${html}</div>`; layer.appendChild(d); }
function closeSheet() { layer.querySelector(".dim")?.remove(); }

/* ---------- данные: демо (localStorage) ---------- */
function localBackend() {
  const K = "netigo-demo-v1";
  const blank = () => ({ events: {}, users: {}, msgs: {}, me: null });
  const load = () => { try { return JSON.parse(localStorage.getItem(K)) || blank(); } catch { return blank(); } };
  let st = load(), authCb = null;
  const evSubs = new Set(), mSubs = new Map();
  const list = () => Object.entries(st.events).map(([id, d]) => ({ id, ...d }));
  const fire = () => { evSubs.forEach(f => f(list())); mSubs.forEach((fs, id) => fs.forEach(f => f(st.msgs[id] || []))); };
  const save = () => { try { localStorage.setItem(K, JSON.stringify(st)); } catch {} fire(); };
  const cur = () => st.me ? { uid: st.me.uid, email: st.me.email, verified: true } : null;
  addEventListener("storage", e => { if (e.key === K) { st = load(); fire(); authCb?.(cur()); } });
  return {
    live: false,
    onAuth(cb) { authCb = cb; setTimeout(() => cb(cur())); },
    async signIn(email) { st.me = { uid: "u" + [...email.toLowerCase()].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7).toString(36), email }; save(); authCb?.(cur()); },
    async signUp(email) { return this.signIn(email); },
    async resendVerify() {}, async checkVerified() { return true; }, async resetPassword() {}, async freshToken() {},
    async signOut() { st.me = null; save(); authCb?.(null); },
    async getProfile(uid) { return st.users[uid] || null; },
    async getProfiles(uids) { const r = {}; uids.forEach(u => { if (st.users[u]) r[u] = st.users[u]; }); return r; },
    async saveProfile(uid, p) { st.users[uid] = p; save(); },
    onEvents(cb) { evSubs.add(cb); setTimeout(() => cb(list())); return () => evSubs.delete(cb); },
    async createEvent(d) { const id = "e" + Date.now().toString(36); st.events[id] = { ...d, createdAt: Date.now() }; save(); return id; },
    async deleteEvent(id) { delete st.events[id]; delete st.msgs[id]; save(); },
    async join(id, uid) { const e = st.events[id]; if (!e || e.members.includes(uid)) return; if (e.members.length >= e.max) throw new Error("full"); e.members.push(uid); save(); },
    async leave(id, uid) { const e = st.events[id]; if (e) { e.members = e.members.filter(x => x !== uid); save(); } },
    onMessages(id, cb) { if (!mSubs.has(id)) mSubs.set(id, new Set()); mSubs.get(id).add(cb); setTimeout(() => cb(st.msgs[id] || [])); return () => mSubs.get(id).delete(cb); },
    async send(id, m) { (st.msgs[id] = st.msgs[id] || []).push({ ...m, at: Date.now() }); save(); }
  };
}

/* ---------- данные: Firebase ---------- */
async function firebaseBackend() {
  const B = "https://www.gstatic.com/firebasejs/10.12.2/";
  const [{ initializeApp }, A, F] = await Promise.all([import(B + "firebase-app.js"), import(B + "firebase-auth.js"), import(B + "firebase-firestore.js")]);
  const fb = initializeApp(firebaseConfig), auth = A.getAuth(fb), db = F.getFirestore(fb);
  auth.languageCode = "ru";
  const ev = id => F.doc(db, "events", id);
  return {
    live: true,
    onAuth(cb) { A.onAuthStateChanged(auth, u => cb(u ? { uid: u.uid, email: u.email, verified: u.emailVerified } : null)); },
    signIn: (email, pw) => A.signInWithEmailAndPassword(auth, email, pw),
    async signUp(email, pw) { const c = await A.createUserWithEmailAndPassword(auth, email, pw); await A.sendEmailVerification(c.user, { url: location.origin + location.pathname }); },
    resendVerify: () => A.sendEmailVerification(auth.currentUser, { url: location.origin + location.pathname }),
    async checkVerified() { await auth.currentUser.reload(); if (!auth.currentUser.emailVerified) return false; await auth.currentUser.getIdToken(true); return true; },
    resetPassword: email => A.sendPasswordResetEmail(auth, email),
    async freshToken() { const u = auth.currentUser; if (!u) return; await u.reload(); await u.getIdToken(true); },
    signOut: () => A.signOut(auth),
    async getProfile(uid) { const s = await F.getDoc(F.doc(db, "users", uid)); return s.exists() ? s.data() : null; },
    async getProfiles(uids) { const r = {}; await Promise.all(uids.map(async u => { try { const s = await F.getDoc(F.doc(db, "users", u)); if (s.exists()) r[u] = s.data(); } catch {} })); return r; },
    saveProfile: (uid, p) => F.setDoc(F.doc(db, "users", uid), p),
    onEvents(cb, err) { return F.onSnapshot(F.query(F.collection(db, "events"), F.limit(500)), s => cb(s.docs.map(d => ({ id: d.id, ...d.data() }))), err); },
    async createEvent(d) { return (await F.addDoc(F.collection(db, "events"), { ...d, createdAt: F.serverTimestamp() })).id; },
    deleteEvent: id => F.deleteDoc(ev(id)),
    join: (id, uid) => F.runTransaction(db, async t => {
      const s = await t.get(ev(id)); if (!s.exists()) throw new Error("gone");
      const d = s.data(); if (d.members.includes(uid)) return;
      if (d.members.length >= d.max) throw new Error("full");
      t.update(ev(id), { members: [...d.members, uid] });
    }),
    leave: (id, uid) => F.updateDoc(ev(id), { members: F.arrayRemove(uid) }),
    onMessages(id, cb, err) {
      return F.onSnapshot(F.query(F.collection(db, "events", id, "messages"), F.orderBy("at"), F.limitToLast(200)),
        s => cb(s.docs.map(d => { const x = d.data(); return { ...x, at: x.at?.toMillis?.() ?? Date.now() }; })), err);
    },
    send: (id, m) => F.addDoc(F.collection(db, "events", id, "messages"), { ...m, at: F.serverTimestamp() })
  };
}

/* ---------- карты: Яндекс Карты (с ключом) или OpenStreetMap ---------- */
const EDIT = location.hash === "#edit-places";           // режим правки меток: сайт/#edit-places
PLACES.forEach(p => { p.fixed = Array.isArray(p.ll); });  // координаты из places.js не перезаписываем
const GEO = "netigo-geo-v2";
let geoCache = {}; try { geoCache = JSON.parse(localStorage.getItem(GEO)) || {}; } catch {}
const saveGeo = () => { try { localStorage.setItem(GEO, JSON.stringify(geoCache)); } catch {} };
let mapsKind = null, mapsPromise = null, geoRunning = false, yaGeoFailed = false;
const sleep = ms => new Promise(r => setTimeout(r, ms));
function addScript(src) { return new Promise((res, rej) => { const s = document.createElement("script"); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s); }); }
function loadLeaflet() {
  if (window.L) return Promise.resolve("osm");
  const l = document.createElement("link"); l.rel = "stylesheet"; l.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"; document.head.appendChild(l);
  return addScript("https://unpkg.com/leaflet@1.9.4/dist/leaflet.js").then(() => "osm");
}
function loadMaps() {
  if (!mapsPromise) mapsPromise = (YANDEX_MAPS_KEY
    ? addScript(`https://api-maps.yandex.ru/2.1/?apikey=${encodeURIComponent(YANDEX_MAPS_KEY)}&lang=ru_RU`).then(() => new Promise(r => window.ymaps.ready(() => r("ya"))))
        .catch(err => { console.error("Яндекс Карты не загрузились, включаю OpenStreetMap", err); return loadLeaflet(); })
    : loadLeaflet())
    .then(k => { mapsKind = k; const c = { ...(geoCache.osm || {}), ...(geoCache[k] || {}) }; PLACES.forEach(p => { if (!p.fixed && c[p.id]) p.ll = c[p.id]; }); return k; })
    .catch(err => { console.error(err); mapsKind = null; });
  return mapsPromise;
}
const pinHTML = (cls, text, size) => `<div class="pin ${cls}" style="width:${size}px;height:${size}px">${esc(text)}</div>`;
function makeMap(el, center, zoom) {
  if (mapsKind === "ya") {
    const m = new ymaps.Map(el, { center, zoom, controls: ["zoomControl", "geolocationControl", "typeSelector", "fullscreenControl"] }, { suppressMapOpenBlock: true, yandexMapDisablePoiInteractivity: true });
    const col = new ymaps.GeoObjectCollection(); m.geoObjects.add(col);
    return {
      add(ll, { cls, text = "", size = 30, popup, drag, onDrag }) {
        const Layout = ymaps.templateLayoutFactory.createClass(`<div style="position:absolute;left:${-size / 2}px;top:${-size / 2}px">${pinHTML(cls, text, size)}</div>`);
        const pm = new ymaps.Placemark(ll, popup ? { balloonContentBody: popup } : {}, { iconLayout: Layout, iconShape: { type: "Circle", coordinates: [0, 0], radius: size / 2 },
          draggable: Boolean(drag), hasBalloon: Boolean(popup), balloonPanelMaxMapArea: 0, hideIconOnBalloonOpen: false, balloonOffset: [0, -size / 2] });
        if (onDrag) pm.events.add("dragend", () => onDrag(pm.geometry.getCoordinates()));
        col.add(pm);
        return { open: () => pm.balloon.open(), move: x => pm.geometry.setCoordinates(x) };
      },
      clear: () => col.removeAll(),
      view: (ll, z) => m.setCenter(ll, z, { duration: 300 }),
      fit: pts => { if (pts.length > 1) m.setBounds(ymaps.util.bounds.fromPoints(pts), { checkZoomRange: true, zoomMargin: 40 }); else if (pts.length) m.setCenter(pts[0], 16); },
      onClick: f => m.events.add("click", e => f(e.get("coords"))),
      close: () => m.balloon.close(),
      destroy: () => m.destroy()
    };
  }
  const m = L.map(el).setView(center, zoom);
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(m);
  const g = L.layerGroup().addTo(m);
  return {
    add(ll, { cls, text = "", size = 30, popup, drag, onDrag }) {
      const mk = L.marker(ll, { draggable: Boolean(drag), icon: L.divIcon({ className: "", html: pinHTML(cls, text, size), iconSize: [size, size], iconAnchor: [size / 2, size / 2], popupAnchor: [0, -size / 2] }) });
      if (popup) mk.bindPopup(popup);
      if (onDrag) mk.on("dragend", () => { const q = mk.getLatLng(); onDrag([q.lat, q.lng]); });
      mk.addTo(g);
      return { open: () => mk.openPopup(), move: x => mk.setLatLng(x) };
    },
    clear: () => g.clearLayers(),
    view: (ll, z) => m.setView(ll, z),
    fit: pts => { if (pts.length) m.fitBounds(pts, { padding: [30, 30] }); },
    onClick: f => m.on("click", e => f([e.latlng.lat, e.latlng.lng])),
    close: () => m.closePopup(),
    destroy: () => m.remove()
  };
}
async function geocodeOne(addr) {
  const q = "Новосибирск, " + addr;
  if (mapsKind === "ya" && !yaGeoFailed) {
    try {
      const r = await ymaps.geocode(q, { results: 1, boundedBy: [[54.75, 82.6], [55.2, 83.3]], strictBounds: true });
      const o = r.geoObjects.get(0); if (o) return o.geometry.getCoordinates();
    } catch (err) { yaGeoFailed = true; console.warn("Геокодер Яндекса недоступен для этого ключа, ищу адреса через OpenStreetMap", err); }
  }
  const r = await fetch("https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=ru&accept-language=ru&q=" + encodeURIComponent(q));
  const j = await r.json(); return j[0] ? [+j[0].lat, +j[0].lon] : null;
}
async function geocodeAll() {
  if (geoRunning || !mapsKind) return; geoRunning = true;
  for (const p of PLACES) {
    if (p.ll || p.nogeo) continue;
    try { const ll = await geocodeOne(p.addr); if (ll) { p.ll = ll; (geoCache[mapsKind] = geoCache[mapsKind] || {})[p.id] = ll; saveGeo(); drawMarkers(); } } catch (err) { console.warn("Не нашли адрес", p.addr, err); }
    if (mapsKind === "osm" || yaGeoFailed) await sleep(1100); // правило Nominatim: не чаще 1 запроса в секунду
  }
  geoRunning = false;
}
const r5 = x => Math.round(x * 1e6) / 1e6;
const placesText = () => `// Места кампуса НГТУ НЭТИ. Координаты: [широта, долгота].\n// Поправить метку: откройте сайт с #edit-places в конце адреса, перетащите метку и скопируйте этот текст.\n\nexport const CAMPUS = ${JSON.stringify(CAMPUS)};\n\nexport const PLACES = [\n${PLACES.map(({ id, kind, short, name, addr, nogeo, note, ll }) => "  " + JSON.stringify({ id, kind, ...(short ? { short } : {}), name, addr, ...(nogeo ? { nogeo } : {}), ...(note ? { note } : {}), ll: ll ? [r5(ll[0]), r5(ll[1])] : null })).join(",\n")}\n];\n`;
window.copyPlaces = () => { const t = placesText(); console.log(t); navigator.clipboard?.writeText(t).catch(() => {}); return "Готово: текст выше — вставьте его в places.js"; };

/* ---------- состояние ---------- */
let api = null;
const S = { mode: "in", email: "", scr: "boot", tab: "feed", user: null, prof: null, guest: false, events: [], loaded: false, filter: "all", q: "", cur: null, names: {}, msgs: [], err: {}, draft: null };
let msgUnsub = null, mainMap = null, pick = null, renderToken = 0;
const DESK = matchMedia("(min-width: 1024px)");
const myId = () => S.user?.verified ? S.user.uid : undefined;
const evById = id => S.events.find(e => e.id === id);
const visible = () => S.events.filter(isActive).sort((a, b) => nextAt(a) - nextAt(b));
const newDraft = () => { const d = new Date(Date.now() + DAY); return { cat: null, title: "", placeId: "campus", placeName: "", room: "", lat: null, lng: null, date: d.toISOString().slice(0, 10), time: "18:00", max: 8, desc: "", level: "любой", repeat: "once" }; };

/* ---------- экраны ---------- */
const nav = () => `<nav class="navbar">${[["feed", "Лента"], ["map", "Карта"], ["my", "Мои"], ["profile", "Профиль"]].map(([k, t]) => `<button class="${S.scr === k ? "on" : ""}" data-a="tab" data-k="${k}">${t}</button>`).join("")}</nav>`;
const demo = () => api && !api.live ? `<div class="banner">Демо-режим: Firebase ещё не подключён, поэтому события видны только в этом браузере, а почта не проверяется. Как подключить — в README.</div>` : "";
const avatar = (size = 36) => `<button class="av" data-a="tab" data-k="profile" aria-label="Профиль" style="width:${size}px;height:${size}px;${S.user ? "" : "background:var(--track);color:#111"}">${S.user ? esc(initials(S.prof?.name)) : "Г"}</button>`;

function card(e) {
  const c = e.members.length, me = myId();
  return `<button class="card ${S.cur === e.id && ["event", "chat"].includes(S.scr) ? "sel" : ""}" data-a="open" data-k="${esc(e.id)}">
  <div class="row" style="gap:0"><span class="lab">${CATS[e.cat]?.[0] || "Событие"}</span><span class="sp"></span>${e.orgUid === me ? '<span class="mine">Ваше</span>' : e.members.includes(me) ? '<span class="mine">Вы идёте</span>' : ""}<b style="font-size:13px">${c} из ${e.max}</b></div>
  <div style="font-size:19px;font-weight:800;margin-top:8px;letter-spacing:-.01em;overflow-wrap:anywhere">${esc(e.title)}</div>
  <div style="font-size:14px;color:#333;margin-top:3px">${when(nextAt(e))} · ${esc(where(e))}</div>
  <div class="bar" style="margin-top:12px"><i style="width:${Math.min(100, c / e.max * 100)}%"></i></div></button>`;
}
const feedHead = () => `<h1 style="margin-top:20px">Лента событий</h1>
    <div style="margin-top:16px">${demo()}</div>
    <input class="inp" id="q" type="search" placeholder="Поиск по названию или месту" value="${esc(S.q)}" style="border-radius:14px">
    <div class="chips row" style="margin-top:14px">${[["all", "Все"], ...Object.keys(CATS).map(k => [k, CATS[k][0]])].map(([k, t]) => `<button class="chip ${S.filter === k ? "on" : ""}" data-a="filter" data-k="${k}">${t}</button>`).join("")}</div>`;
const GROUPS = [["Учебные корпуса", ["campus", "corp"]], ["Спорт и досуг", ["sport", "other"]], ["Общежития", ["dorm"]], ["Транспорт", ["metro"]]];
const legend = () => `<div class="legend"><span><i style="background:var(--mar)"></i>Общежитие</span><span><i style="background:#fff;border:2px solid #111"></i>Корпуса и др.</span><span><i style="background:#2D5BD3"></i>Спорт</span><span><i style="background:var(--g)"></i>Есть события</span><span><i style="background:var(--red)"></i>Ваши события</span></div>`;
const mapCredit = () => `<p class="note" style="margin-top:10px">${mapsKind === "osm" ? "Карта © участники OpenStreetMap." : "Карта — Яндекс Карты."} Адреса общежитий — с сайта nstu.ru.</p>`;
function feedList() {
  if (!S.loaded) return `<div class="spin"></div>`;
  const q = S.q.trim().toLowerCase();
  const all = visible(), list = all.filter(e => (S.filter === "all" || e.cat === S.filter) && (e.title + " " + where(e) + " " + (e.desc || "")).toLowerCase().includes(q));
  if (!all.length) return `<div class="empty">Пока ни одного события. Создайте первое — это займёт минуту.<button class="btn grn" style="margin-top:16px;height:48px;font-size:13px" data-a="create">+ Создать событие</button></div>`;
  return list.length ? list.map(card).join("") : `<div class="empty">Ничего не нашлось. Попробуйте другой запрос или фильтр.</div>`;
}

const V = {
  boot: () => `<div class="scr"><div class="spin"></div></div>`,

  error: () => `<div class="scr"><h1>Не удалось подключиться</h1><p style="margin-top:12px">${esc(S.err.fatal || "")}</p>${S.user ? "" : `<p class="note" style="margin-top:8px">Проверьте firebaseConfig в config.js и подключение к интернету.</p>`}<button class="btn out" style="margin-top:24px" data-a="reload">Обновить</button>${S.user ? `<button class="btn red" style="margin-top:10px" data-a="logout">Выйти и войти снова</button>` : ""}</div>`,

  login: () => { const up = S.mode === "up"; return `<div class="scr">
    <div class="hide-desk"><div class="logo">${logo(60)}<div class="brand" style="font-size:26px">NETI<br><b>GO</b></div></div>
    <h1 style="margin-top:28px">Встречи в кампусе НГТУ НЭТИ — в один клик</h1>
    <p style="font-size:17px;color:#333;margin-top:10px">Найди компанию для спорта, игр и проектов</p></div>
    <h1 class="show-desk">${up ? "Регистрация" : "Вход"}</h1>
    <div class="chips" style="margin-top:22px"><button class="chip ${up ? "" : "on"}" data-a="mode" data-k="in">Вход</button><button class="chip ${up ? "on" : ""}" data-a="mode" data-k="up">Регистрация</button></div>
    <form data-f="login" style="display:flex;flex-direction:column;margin-top:18px">
      <label class="lab" for="em">Корпоративная почта</label>
      <input class="inp ${S.err.em ? "err" : ""}" id="em" type="email" inputmode="email" autocomplete="email" placeholder="ivanov.2023@stud.nstu.ru" value="${esc(S.email || "")}" style="margin-top:8px">
      <label class="lab" for="pw" style="margin-top:14px">Пароль</label>
      <input class="inp ${S.err.pw ? "err" : ""}" id="pw" type="password" autocomplete="${up ? "new-password" : "current-password"}" placeholder="${up ? "Не короче 6 символов" : ""}" style="margin-top:8px">
      ${S.err.msg ? `<div class="hint">${esc(S.err.msg)}</div>` : `<p class="note" style="margin-top:8px">${!api?.live ? "Демо-режим: вход сразу, почта и пароль не проверяются." : up ? "Пришлём письмо, чтобы подтвердить, что почта ваша." : "Вход только для студентов и сотрудников НГТУ."}</p>`}
      <button class="btn red" style="margin-top:20px" ${S.busy ? "disabled" : ""}>${up ? "Зарегистрироваться" : "Войти"}</button>
    </form>
    ${!up && api?.live ? `<button class="cap" style="margin-top:10px;text-decoration:underline;align-self:center" data-a="forgot">Забыли пароль?</button>` : ""}
    <button class="btn out" data-a="guest" style="margin-top:12px">Войти как гость</button>
    <p class="cap" style="margin-top:12px">Гость видит ленту и карту. Записаться и создать событие можно после входа.</p>
    <div style="margin-top:auto"></div></div>`; },

  verify: () => `<div class="scr"><div class="logo">${logo(44)}<div class="brand" style="font-size:20px">NETI <b>GO</b></div></div>
    <h1 style="margin-top:28px">Подтвердите почту</h1>
    <p style="font-size:16px;margin-top:12px">Мы отправили письмо на <b>${esc(S.user?.email)}</b>. Перейдите по ссылке из письма, затем вернитесь сюда.</p>
    <p class="note" style="margin-top:10px">Письма нет пару минут — загляните в «Спам».</p>
    ${S.err.msg ? `<div class="hint" style="margin-top:12px">${esc(S.err.msg)}</div>` : ""}
    <div style="margin-top:auto;padding-top:24px"></div>
    <button class="btn red" data-a="verified" ${S.busy ? "disabled" : ""}>Я подтвердил</button>
    <button class="btn out" style="margin-top:10px" data-a="resend">Отправить письмо ещё раз</button>
    <button class="cap" style="margin-top:14px;text-decoration:underline;align-self:center" data-a="logout">Выйти и сменить почту</button></div>`,

  setup: () => { const p = S.prof || {}; const ints = new Set(p.interests || []); return `<div class="scr">
    ${S.prof ? `<button class="back" data-a="tab" data-k="profile">← Назад</button>` : ""}
    <div class="lab" style="margin-top:${S.prof ? 22 : 8}px">${esc(S.user.email)}</div>
    <h1 style="margin-top:8px">${S.prof ? "Профиль" : "Давайте знакомиться"}</h1>
    <form data-f="setup" style="display:flex;flex-direction:column;margin-top:22px">
      <label class="lab" for="nm">Имя и фамилия</label>
      <input class="inp ${S.err.nm ? "err" : ""}" id="nm" maxlength="60" autocomplete="name" placeholder="Например, Иван Петров" value="${esc(p.name || "")}" style="margin-top:8px">
      ${S.err.nm ? '<div class="hint">Как вас будут видеть другие участники</div>' : ""}
      <label class="lab" for="gr" style="margin-top:16px">Учебная группа</label>
      <input class="inp" id="gr" maxlength="20" placeholder="Например, АП-626" value="${esc(p.group || "")}" style="margin-top:8px">
      <div class="lab" style="margin-top:16px">Что интересно</div>
      <div class="chips" style="margin-top:8px">${Object.keys(CATS).filter(k => k !== "other").map(k => `<button type="button" class="chip ${ints.has(k) ? "on" : ""}" data-a="int" data-k="${k}">${CATS[k][0]}</button>`).join("")}</div>
      <button class="btn red" style="margin-top:28px">Сохранить</button>
    </form></div>`; },

  feed: () => `<div class="scr nav">
    <div class="row"><div class="logo" style="gap:10px">${logo(32)}<div class="brand" style="font-size:16px">NETI <b>GO</b></div></div><span class="sp"></span>${avatar()}</div>
    ${feedHead()}
    <div class="list" id="feedlist" style="margin-top:16px">${feedList()}</div></div>
    <button class="btn grn fab" data-a="create">+ Создать</button>${nav()}`,

  event: () => {
    const e = evById(S.cur); if (!e) return `<div class="scr"><button class="back" data-a="tab" data-k="${S.tab}">← Назад</button><div class="empty" style="margin-top:24px">Событие отменено или удалено.</div></div>`;
    const me = myId(), c = e.members.length, j = e.members.includes(me), own = e.orgUid === me, ll = llOf(e), addr = e.placeId === "custom" ? e.placeName : (placeOf(e.placeId) ? placeQuery(placeOf(e.placeId)) : e.placeName);
    const names = e.members.map(u => S.names[u]?.name).filter(Boolean);
    return `<div class="scr">
    <button class="back" data-a="tab" data-k="${S.tab}">← Назад</button>
    <div class="lab" style="margin-top:22px">${CATS[e.cat]?.[0] || ""}</div>
    <h1 style="margin-top:8px">${esc(e.title)}</h1>
    <p style="font-size:16px;margin-top:10px">${when(nextAt(e))}<br>${esc(where(e))}</p>
    <div class="links"><a href="${gis(addr, ll)}" target="_blank" rel="noopener">Маршрут в 2ГИС</a><a href="${yan(addr, ll)}" target="_blank" rel="noopener">Яндекс Карты</a></div>
    <div class="chips" style="margin-top:14px"><span class="tag g">↻ ${esc(repText(e))}</span><span class="tag o">Уровень: ${esc(e.level || "любой")}</span></div>
    ${e.desc ? `<div class="lab" style="margin-top:20px">Описание</div><p style="font-size:15px;margin-top:6px;color:#222;white-space:pre-wrap;overflow-wrap:anywhere">${esc(e.desc)}</p>` : ""}
    <div class="lab" style="margin-top:18px">Организатор</div>
    <div class="row" style="margin-top:8px"><div class="av" style="width:42px;height:42px;font-size:13px;border:0">${esc(initials(e.orgName))}</div>
      <div><div style="font-weight:600">${esc(e.orgName || "Студент НГТУ")}${own ? " (вы)" : ""}</div><div style="font-size:12.5px;color:var(--muted)">${esc(e.orgGroup || "")}</div></div></div>
    <div class="card" style="margin-top:18px">
      <div style="font-size:30px;font-weight:900;letter-spacing:-.03em;line-height:1">${c} из ${e.max}</div>
      <div style="font-size:13.5px;color:#333;margin-top:4px">${c >= e.max ? "Мест больше нет" : "Свободно ещё " + (e.max - c) + " " + plural(e.max - c, "место", "места", "мест")}</div>
      <div class="bar" style="margin-top:12px"><i style="width:${Math.min(100, c / e.max * 100)}%"></i></div>
      ${S.user ? `<p style="font-size:13.5px;color:#333;margin-top:12px">${names.length ? "Идут: " + names.map(esc).join(", ") : "Загружаем участников…"}</p>` : `<p class="note" style="margin-top:12px">Имена участников видны после входа.</p>`}
    </div>
    ${e.repeat === "weekly" ? `<p class="note" style="margin-top:10px">Запись общая для всех повторов: если не идёте на ближайшую встречу, нажмите «Не пойду».</p>` : ""}
    <div style="margin-top:auto;padding-top:24px;display:flex;gap:12px">
      ${own ? `<button class="btn out" style="flex:1.4" data-a="cancel">Отменить</button>`
            : `<button class="btn ${j ? "out" : "grn"}" style="flex:1.4" data-a="join" ${!j && c >= e.max ? "disabled" : ""}>${j ? "Не пойду" : "Иду"}</button>`}
      <button class="btn out" style="flex:1" data-a="chat">Чат</button></div></div>`;
  },

  chat: () => { const e = evById(S.cur); if (!e) return V.event(); return `<div class="scr" style="padding-bottom:100px">
    <button class="back" data-a="open" data-k="${esc(e.id)}">← Назад</button>
    <div class="lab" style="margin-top:20px">Чат события</div><h1 style="margin-top:6px;font-size:26px">${esc(e.title)}</h1>
    <div class="msgs">${S.msgs.length ? S.msgs.map(m => `<div class="msg ${m.uid === myId() ? "me" : ""}"><small>${esc(m.name || "Участник")}</small>${esc(m.text)}</div>`).join("") : '<div class="empty">Сообщений пока нет. Напишите первым.</div>'}</div></div>
    <form class="chatbar" data-f="send"><input class="inp" id="msg" placeholder="Сообщение" maxlength="1000" style="height:48px" autocomplete="off"><button class="btn grn" style="width:110px;height:48px;font-size:13px;letter-spacing:.08em">Отправить</button></form>`; },

  create1: () => { const d = S.draft; return `<div class="scr">
    <button class="back" data-a="tab" data-k="${S.tab}">← Назад</button>
    <div class="lab" style="margin-top:22px">Новое событие · шаг 1 из 2</div>
    <div class="steps" style="margin-top:10px"><i class="on"></i><i></i></div>
    <h1 style="margin-top:18px">Что будем делать?</h1>
    <p style="font-size:15px;color:#333;margin-top:10px">Выберите тип встречи — на следующем шаге заполните детали</p>
    <div class="tiles" style="margin-top:22px">${Object.entries(CATS).map(([k, [t, s]]) => `<button class="tile ${d.cat === k ? "on" : ""}" data-a="pick" data-k="${k}"><b>${t}</b><span>${s}</span></button>`).join("")}</div>
    <div style="margin-top:auto;padding-top:24px"></div>
    <button class="btn red" data-a="next" ${d.cat ? "" : "disabled"}>Далее</button>
    <p class="cap" style="margin-top:12px">${d.cat ? "Выбрано: " + CATS[d.cat][0] : "Выберите тип встречи"}</p></div>`; },

  create2: () => { const d = S.draft, E = S.err; return `<div class="scr">
    <button class="back" data-a="go" data-k="create1">← Назад</button>
    <div class="lab" style="margin-top:22px">Новое событие · шаг 2 из 2</div>
    <div class="steps" style="margin-top:10px"><i class="on"></i><i class="on"></i></div>
    <div class="row" style="margin-top:16px"><h1>Детали</h1><span class="sp"></span><button class="chip on" style="min-height:32px;font-size:13px" data-a="go" data-k="create1">${CATS[d.cat][0]}</button></div>
    <label class="lab" for="f-title" style="margin-top:16px">Название</label>
    <input class="inp ${E.title ? "err" : ""}" id="f-title" data-d="title" maxlength="80" value="${esc(d.title)}" placeholder="Например, Волейбол" style="margin-top:7px">
    <label class="lab" for="f-place" style="margin-top:14px">Где</label>
    <select class="inp" id="f-place" data-d="placeId" style="margin-top:7px">
      ${GROUPS.map(([t, kinds]) => `<optgroup label="${t}">${PLACES.filter(p => kinds.includes(p.kind) && p.kind !== "metro").map(p => `<option value="${p.id}" ${d.placeId === p.id ? "selected" : ""} ${p.id === "d1" ? "disabled" : ""}>${esc(p.name)}${p.id === "d1" ? " — на ремонте" : ""}</option>`).join("")}</optgroup>`).join("")}
      <option value="custom" ${d.placeId === "custom" ? "selected" : ""}>Другое место — отметить на карте</option></select>
    ${d.placeId === "custom" ? `<input class="inp ${E.placeName ? "err" : ""}" data-d="placeName" maxlength="80" value="${esc(d.placeName)}" placeholder="Название места, например «Кофейня у метро»" style="margin-top:8px">
      <div class="pickmap" id="pickmap"></div><p class="note" style="margin-top:6px;${E.pin ? "color:var(--red)" : ""}">Нажмите на карту, чтобы поставить метку.</p>` : ""}
    <input class="inp" data-d="room" maxlength="60" value="${esc(d.room)}" placeholder="${placeOf(d.placeId)?.kind === "corp" ? "Аудитория, например 218" : d.placeId === "campus" ? "Корпус и аудитория, например «7 корпус, 218»" : "Уточнение: этаж, холл, зал"}" style="margin-top:8px">
    <div class="row" style="margin-top:14px;align-items:flex-start;gap:10px">
      <div style="flex:1.3"><label class="lab" for="f-date">Дата</label><input class="inp ${E.date ? "err" : ""}" id="f-date" type="date" data-d="date" value="${esc(d.date)}" style="margin-top:7px;padding:0 10px"></div>
      <div style="flex:1"><label class="lab" for="f-time">Время</label><input class="inp" id="f-time" type="time" data-d="time" value="${esc(d.time)}" style="margin-top:7px;padding:0 10px"></div></div>
    ${E.date ? `<div class="hint">Выберите дату и время в будущем</div>` : ""}
    <div class="row" style="margin-top:14px;align-items:flex-start;gap:10px">
      <div style="flex:1"><div class="lab">Сколько людей</div><div class="inp" style="margin-top:7px;display:flex;align-items:center;justify-content:space-between;font-weight:700;padding:0 4px">
        <button type="button" data-a="max" data-k="-1" aria-label="Меньше" style="width:44px;height:44px">−</button><span>${d.max}</span><button type="button" data-a="max" data-k="1" aria-label="Больше" style="width:44px;height:44px">+</button></div></div>
      <div style="flex:1"><label class="lab" for="f-level">Уровень</label><input class="inp" id="f-level" data-d="level" maxlength="30" value="${esc(d.level)}" style="margin-top:7px"></div></div>
    <label class="lab" for="f-desc" style="margin-top:14px">Описание</label>
    <textarea class="inp" id="f-desc" data-d="desc" maxlength="600" placeholder="Что будет, что взять с собой" style="margin-top:7px">${esc(d.desc)}</textarea>
    <div class="lab" style="margin-top:14px">Как часто</div>
    <div class="chips" style="margin-top:7px">${[["once", "Один раз"], ["weekly", "Каждую неделю"]].map(([k, t]) => `<button type="button" class="chip ${d.repeat === k ? "on" : ""}" data-a="rep" data-k="${k}">${t}</button>`).join("")}</div>
    ${Object.keys(E).length ? `<div class="hint" style="margin-top:14px">Проверьте поля, отмеченные красным</div>` : ""}
    <div style="margin-top:auto;padding-top:22px"></div>
    <button class="btn red" data-a="publish" ${S.busy ? "disabled" : ""}>Опубликовать</button>
    <p class="cap" style="margin-top:12px">Карточка сразу появится в ленте</p></div>`; },

  map: () => `<div class="scr nav">
    <div class="row"><div><div class="lab">НГТУ НЭТИ</div><h1 style="margin-top:6px">Карта</h1></div><span class="sp"></span>${avatar()}</div>
    <div class="mapwrap" style="margin-top:14px">
      <div>
        <div class="chips"><button class="chip" data-a="fit" data-k="campus">Кампус</button><button class="chip" data-a="fit" data-k="all">Все общежития</button></div>
        <div class="map" id="map" style="margin-top:12px"></div>
        ${legend()}
      </div>
      <div>
        ${EDIT ? `<div class="card" style="border-color:var(--red);margin-bottom:16px"><b>Правка меток</b>
          <p class="note" style="margin-top:6px">Выберите место в списке ниже и нажмите на карте нужное здание (или перетащите метку). Потом скопируйте текст и замените им всё содержимое файла places.js на GitHub.</p>
          <p id="editSel" style="margin-top:8px;font-weight:700;color:var(--red)">${S.editPlace ? "Ставим: " + esc(placeOf(S.editPlace)?.name || "") + " — нажмите на карте" : "Место не выбрано"}</p>
          <textarea id="placesOut" class="inp" readonly style="height:150px;margin-top:10px;font:11.5px/1.35 ui-monospace,monospace">${esc(placesText())}</textarea>
          <button class="btn red" style="margin-top:10px;height:46px;font-size:13px" data-a="copyplaces">Скопировать</button></div>` : ""}
        ${GROUPS.map(([t, kinds]) => `<div class="lab" style="margin-top:14px">${t}</div>
        <div class="plist" style="margin-top:2px">${PLACES.filter(p => kinds.includes(p.kind)).map(p => { const n = visible().filter(e => e.placeId === p.id).length; return `<button data-a="${EDIT ? "editplace" : "focus"}" data-k="${p.id}" style="${S.editPlace === p.id ? "background:#FFF4F5" : ""}"><span style="flex:1"><b style="font-size:15px">${esc(p.name)}</b><br><span class="note">${esc(p.addr)}${p.note ? " · " + esc(p.note) : ""}</span></span>${!p.ll ? '<span class="tag o">нет на карте</span>' : n ? `<span class="tag g">${n} ${plural(n, "событие", "события", "событий")}</span>` : ""}</button>`; }).join("")}</div>`).join("")}
        ${mapCredit()}
      </div>
    </div></div>${nav()}`,

  my: () => { const me = myId(); const vis = visible(); const g = vis.filter(e => e.members.includes(me) && e.orgUid !== me), m = vis.filter(e => e.orgUid === me);
    return `<div class="scr nav"><div class="row"><div><div class="lab">Мои встречи</div><h1 style="margin-top:6px">Мои</h1></div><span class="sp"></span>${avatar()}</div>
    ${!S.user ? `<div class="empty" style="margin-top:22px">Войдите по корпоративной почте, чтобы записываться на встречи.<button class="btn red" style="margin-top:16px;height:48px;font-size:13px" data-a="relogin">Войти</button></div>` : `
    <div class="lab" style="margin-top:22px">Я иду</div><div class="list" style="margin-top:10px">${g.length ? g.map(card).join("") : '<div class="empty">Вы пока ни на что не записались. Нажмите «Иду» в карточке события.</div>'}</div>
    <div class="lab" style="margin-top:24px">Я организую</div><div class="list" style="margin-top:10px">${m.length ? m.map(card).join("") : '<div class="empty">Своих событий нет. Создайте первое — это два шага.</div>'}</div>`}</div>${nav()}`; },

  profile: () => { const p = S.prof; return `<div class="scr nav"><div class="lab">Аккаунт</div><h1 style="margin-top:6px">Профиль</h1>
    ${S.user ? `<div class="row" style="margin-top:22px"><div class="av" style="width:60px;height:60px;font-size:18px;border:0">${esc(initials(p?.name))}</div>
      <div><div style="font-size:18px;font-weight:700">${esc(p?.name || "")}</div><div style="font-size:14px;color:var(--muted);overflow-wrap:anywhere">${esc(S.user.email)}${p?.group ? " · " + esc(p.group) : ""}</div></div></div>
      <div class="lab" style="margin-top:22px">Интересы</div><div class="chips" style="margin-top:8px">${(p?.interests || []).map(k => `<span class="chip on">${CATS[k]?.[0] || ""}</span>`).join("") || '<span class="note">Не выбраны</span>'}</div>
      <button class="btn out" style="margin-top:28px" data-a="go" data-k="setup">Изменить профиль</button>
      <button class="btn out" style="margin-top:10px" data-a="logout">Выйти</button>`
    : `<div class="card" style="margin-top:22px;border-color:var(--line)"><b>Гостевой режим</b><p style="font-size:14.5px;color:#333;margin-top:6px">Можно смотреть ленту и карту. Чтобы записываться, писать в чат и создавать события, войдите по корпоративной почте НГТУ.</p></div>
      <button class="btn red" style="margin-top:20px" data-a="relogin">Войти по почте</button>`}
    ${demo() ? `<div style="margin-top:20px">${demo()}</div>` : ""}</div>${nav()}`; }
};

/* ---------- отрисовка ---------- */
const NAV = [["feed", "Лента"], ["map", "Карта"], ["my", "Мои"], ["profile", "Профиль"]];
function sidebar() {
  const p = S.prof;
  return `<aside class="side">
    <div class="logo">${logo(40)}<div class="brand" style="font-size:20px">NETI <b>GO</b></div></div>
    <nav class="snav">${NAV.map(([k, t]) => `<button class="${S.tab === k ? "on" : ""}" data-a="tab" data-k="${k}">${t}</button>`).join("")}</nav>
    <button class="btn grn" style="height:50px;font-size:13.5px" data-a="create">+ Создать событие</button>
    <div class="sp"></div>
    ${S.user ? `<button class="suser" data-a="tab" data-k="profile"><span class="av" style="border:0">${esc(initials(p?.name))}</span><span style="min-width:0;text-align:left"><b style="display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(p?.name || "")}</b><span class="note" style="display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(S.user.email)}</span></span></button>`
      : `<div class="note">Вы вошли как гость</div><button class="btn red" style="height:46px;font-size:13px" data-a="relogin">Войти по почте</button>`}
  </aside>`;
}
const mapPanel = () => `<div class="panelmap"><div class="row"><div><div class="lab">Карта событий</div><div style="font-size:22px;font-weight:800;margin-top:4px">Где собираются сегодня</div></div><span class="sp"></span><button class="chip" data-a="fit" data-k="all">Все общежития</button></div>
  <div class="map" id="map" style="margin-top:14px"></div>${legend()}<p class="note" style="margin-top:8px">Нажмите на карточку слева, чтобы открыть событие.</p></div>`;
function screenHTML() {
  if (!DESK.matches || ["boot", "error"].includes(S.scr)) return V[S.scr]();
  if (["login", "verify"].includes(S.scr) || (S.scr === "setup" && !S.hadProfile))
    return `<div class="authwrap"><section class="hero">
      <div class="logo">${logo(56)}<div class="brand" style="font-size:26px;color:#fff">NETI<br><b style="color:#fff">GO</b></div></div>
      <div><h1 style="font-size:52px;color:#fff">Встречи в кампусе НГТУ НЭТИ — в один клик</h1>
      <p style="font-size:19px;margin-top:16px;color:#d6ece0;max-width:560px">Найди компанию для спорта, настолок, проектов и учёбы — среди своих, рядом с корпусами и общежитиями.</p>
      <div class="herolist"><span>Лента событий кампуса</span><span>Запись в один клик</span><span>Карта корпусов и всех общежитий</span><span>Чат внутри события</span></div></div>
      <p style="color:#b8d8c6;font-size:14px">Для студентов и сотрудников НГТУ НЭТИ · работает в браузере</p></section>
      <div class="authcol">${V[S.scr]()}</div></div>`;
  const split = S.tab === "feed" && ["feed", "event", "chat"].includes(S.scr);
  const main = split
    ? `<div class="split"><div class="col-list">${feedHead()}<div class="list" id="feedlist" style="margin-top:16px">${feedList()}</div></div><div class="col-panel">${S.scr === "feed" ? mapPanel() : V[S.scr]()}</div></div>`
    : `<div class="page ${S.scr === "map" ? "wide" : ""}">${V[S.scr]()}</div>`;
  return `<div class="desk">${sidebar()}<main class="deskmain">${main}</main></div>`;
}
function render(keep) {
  const y = scrollY, panel = $(".col-panel"), py = panel?.scrollTop || 0, list = $(".col-list"), ly = list?.scrollTop || 0;
  renderToken++;
  if (mainMap) { mainMap.destroy(); mainMap = null; }
  if (pick) { pick.destroy(); pick = null; }
  app.innerHTML = screenHTML();
  scrollTo(0, keep ? y : 0);
  if (keep) { const p2 = $(".col-panel"); if (p2) p2.scrollTop = py; }
  const l2 = $(".col-list"); if (l2) l2.scrollTop = ly;
  mountMaps();
  if (S.scr === "chat") { scrollTo(0, document.body.scrollHeight); const p3 = $(".col-panel"); if (p3) p3.scrollTop = p3.scrollHeight; }
}
function go(scr, keep) { S.scr = scr; S.err = {}; if (scr !== "chat" && msgUnsub) { msgUnsub(); msgUnsub = null; } render(keep); }
DESK.addEventListener?.("change", () => render(true));
addEventListener("hashchange", () => { if ((location.hash === "#edit-places") !== EDIT) location.reload(); });

/* ---------- карта на странице ---------- */
async function mountMaps() {
  const el = $("#map"), pel = $("#pickmap"); if (!el && !pel) return;
  const tok = renderToken;
  await loadMaps();
  if (tok !== renderToken) return;
  if (!mapsKind) { [el, pel].forEach(x => { if (x) x.innerHTML = '<div class="empty" style="margin:20px">Карта не загрузилась. Проверьте интернет и обновите страницу.</div>'; }); return; }
  if (el) {
    mainMap = makeMap(el, CAMPUS, 15); drawMarkers(); geocodeAll();
    if (EDIT) mainMap.onClick(ll => {
      const p = placeOf(S.editPlace); if (!p) { toast("Сначала выберите место в списке справа"); return; }
      setPlace(p, ll); drawMarkers(); toast(p.name + ": метка поставлена");
    });
  }
  if (pel) {
    const d = S.draft; pick = makeMap(pel, d.lat != null ? [d.lat, d.lng] : CAMPUS, 16);
    let mk = d.lat != null ? pick.add([d.lat, d.lng], { cls: "ev", size: 24 }) : null;
    pick.onClick(ll => { d.lat = ll[0]; d.lng = ll[1]; if (mk) mk.move(ll); else mk = pick.add(ll, { cls: "ev", size: 24 }); });
  }
}
function setPlace(p, ll) {
  p.ll = ll; (geoCache[mapsKind] = geoCache[mapsKind] || {})[p.id] = ll; saveGeo();
  const o = $("#placesOut"); if (o) o.value = placesText();
}
function placePopup(p) {
  const evs = visible().filter(e => e.placeId === p.id);
  return `<b>${esc(p.name)}</b><br><span style="color:#555">${esc(p.addr)}${p.note ? "<br>" + esc(p.note) : ""}</span>
    ${evs.length ? `<div style="margin-top:8px">${evs.slice(0, 5).map(e => `<a href="#" data-a="open" data-k="${esc(e.id)}" style="display:block;margin-top:4px;font-weight:600">${esc(e.title)} — ${when(nextAt(e))}</a>`).join("")}</div>` : '<div style="margin-top:6px;color:#555">Событий пока нет</div>'}
    <div class="links"><a href="${gis(placeQuery(p), p.ll)}" target="_blank" rel="noopener">2ГИС</a><a href="${yan(placeQuery(p), p.ll)}" target="_blank" rel="noopener">Яндекс Карты</a></div>`;
}
function drawMarkers() {
  if (!mainMap) return;
  mainMap.clear();
  const me = myId(), vis = visible();
  PLACES.forEach(p => {
    if (!p.ll) return;
    const evs = vis.filter(e => e.placeId === p.id), n = evs.length;
    const label = p.short || p.name.replace(/\D/g, "");
    const cls = n ? "ev" + (evs.some(e => e.orgUid === me || e.members.includes(me)) ? " mineev" : "") : p.kind === "dorm" ? "dorm" : p.kind === "sport" ? "sport" : "place";
    p._mk = mainMap.add(p.ll, { cls, text: n ? label + "·" + n : label, size: p.kind === "campus" ? 46 : n ? 42 : label.length > 1 ? 34 : 30, popup: placePopup(p),
      drag: EDIT, onDrag: EDIT ? ll => setPlace(p, ll) : null });
  });
  vis.filter(e => e.placeId === "custom" && e.lat != null).forEach(e => {
    const mine = e.orgUid === me || e.members.includes(me);
    mainMap.add([e.lat, e.lng], { cls: "ev" + (mine ? " mineev" : ""), text: String(e.members.length), size: 32,
      popup: `<b>${esc(e.title)}</b><br>${when(nextAt(e))}<br>${esc(where(e))}<div class="links"><a href="#" data-a="open" data-k="${esc(e.id)}">Открыть</a><a href="${yan("", [e.lat, e.lng])}" target="_blank" rel="noopener">Яндекс Карты</a></div>` });
  });
}

/* ---------- действия ---------- */
function needUser(what) {
  if (S.user) return false;
  sheet(`<h3>Нужен вход по почте</h3><p style="font-size:15px;color:#333">${what}, войдите по корпоративной почте НГТУ. Гостям доступен только просмотр.</p>
    <button class="btn red" style="margin-top:18px" data-a="relogin">Войти по почте</button><button class="btn out" style="margin-top:10px" data-a="close">Остаться гостем</button>`);
  return true;
}
async function loadNames(e) {
  if (!S.user || !e) return;
  const need = e.members.filter(u => !S.names[u]); if (!need.length) return;
  Object.assign(S.names, await api.getProfiles(need));
  if (S.scr === "event" && S.cur === e.id) render(true);
}
function authMsg(err) {
  const c = err?.code || "";
  if (c.includes("email-already-in-use")) return "Аккаунт с этой почтой уже есть — нажмите «Вход».";
  if (c.includes("invalid-credential") || c.includes("wrong-password") || c.includes("user-not-found")) return "Неверная почта или пароль.";
  if (c.includes("weak-password")) return "Пароль слишком простой — не короче 6 символов.";
  if (c.includes("too-many-requests")) return "Слишком много попыток. Подождите пару минут.";
  if (c.includes("network")) return "Нет связи с сервером. Проверьте интернет.";
  return "Не получилось. Попробуйте ещё раз.";
}
const fail = err => {
  console.error(err);
  const c = err?.code || "";
  toast(err?.message === "full" ? "Мест больше нет"
    : c.includes("permission-denied") ? "Нет доступа к базе. Выйдите и войдите снова; если не поможет — проверьте правила Firestore (код: permission-denied)."
    : c.includes("not-found") || c.includes("failed-precondition") ? "База Firestore не найдена: создайте её в консоли Firebase (код: " + c + ")."
    : c.includes("unavailable") ? "Нет связи с базой. Проверьте интернет."
    : "Не получилось (" + (c || err?.message || "ошибка") + "). Попробуйте ещё раз.");
};

document.addEventListener("click", async ev => {
  const t = ev.target.closest("[data-a]"); if (!t) return;
  const a = t.dataset.a, k = t.dataset.k, d = S.draft;
  if (t.tagName === "A" && t.getAttribute("href") === "#") ev.preventDefault();
  switch (a) {
    case "close": if (ev.target === t || t.tagName === "BUTTON") closeSheet(); break;
    case "reload": location.reload(); break;
    case "guest": S.guest = true; S.tab = "feed"; go("feed"); break;
    case "relogin": closeSheet(); S.guest = false; go("login"); break;
    case "logout": await api.signOut(); S.prof = null; S.guest = false; go("login"); break;
    case "int": t.classList.toggle("on"); break;
    case "mode": S.mode = k; S.email = $("#em")?.value.trim() || S.email; go("login"); break;
    case "forgot": { const em = $("#em").value.trim(); if (!domRe.test(em)) { S.email = em; S.err = { em: 1, msg: "Введите корпоративную почту, и мы пришлём ссылку для смены пароля" }; render(true); return; }
      try { await api.resetPassword(em); toast("Письмо для смены пароля отправлено на " + em); } catch (err) { fail(err); } break; }
    case "resend": try { await api.resendVerify(); toast("Письмо отправлено ещё раз"); } catch (err) { S.err = { msg: authMsg(err) }; render(true); } break;
    case "verified": S.busy = true; render(true);
      try { const ok = await api.checkVerified(); S.busy = false; if (!ok) { S.err = { msg: "Почта ещё не подтверждена. Откройте ссылку из письма." }; render(true); return; } S.user.verified = true; await afterLogin(); }
      catch (err) { S.busy = false; S.err = { msg: authMsg(err) }; render(true); } break;
    case "tab": closeSheet(); S.tab = k; go(k); break;
    case "go": go(k); break;
    case "filter": S.filter = k; app.querySelectorAll("[data-a=filter]").forEach(b => b.classList.toggle("on", b.dataset.k === k)); $("#feedlist").innerHTML = feedList(); break;
    case "open": mainMap?.close(); S.cur = k; go("event"); loadNames(evById(k)); break;
    case "editplace": { S.editPlace = k; const p = placeOf(k); app.querySelectorAll("[data-a=editplace]").forEach(b => b.style.background = b.dataset.k === k ? "#FFF4F5" : "");
      const sel = $("#editSel"); if (sel) sel.textContent = "Ставим: " + p.name + " — нажмите на карте";
      if (p.ll && mainMap) mainMap.view(p.ll, 17); break; }
    case "copyplaces": { const o = $("#placesOut"); o?.select(); try { await navigator.clipboard.writeText(placesText()); toast("Скопировано — вставьте в places.js"); } catch { toast("Выделите текст и скопируйте вручную (Ctrl+C)"); } break; }
    case "fit": if (!mainMap) break; if (k === "campus") mainMap.view(CAMPUS, 15); else mainMap.fit(PLACES.filter(p => p.ll).map(p => p.ll)); break;
    case "focus": { const p = placeOf(k); if (mainMap && p?.ll) { if (!DESK.matches) scrollTo({ top: 0, behavior: "smooth" }); mainMap.view(p.ll, 17); setTimeout(() => p._mk?.open(), 350); } else if (!p?.ll) toast("Ищем это место на карте, попробуйте через пару секунд"); break; }
    case "join": { if (needUser("Чтобы записаться")) return; const e = evById(S.cur); const j = e.members.includes(myId());
      try { j ? await api.leave(e.id, myId()) : await api.join(e.id, myId()); toast(j ? "Вы отменили запись" : "Готово! Вы идёте на «" + e.title + "»"); S.names[myId()] = S.prof; } catch (err) { fail(err); } break; }
    case "cancel": sheet(`<h3>Отменить событие?</h3><p style="font-size:15px;color:#333">Карточка исчезнет из ленты у всех участников. Это нельзя вернуть.</p><button class="btn red" style="margin-top:18px" data-a="cancel2">Отменить событие</button><button class="btn out" style="margin-top:10px" data-a="close">Оставить</button>`); break;
    case "cancel2": closeSheet(); try { await api.deleteEvent(S.cur); toast("Событие отменено"); go(S.tab); } catch (err) { fail(err); } break;
    case "chat": if (needUser("Чтобы читать и писать в чат")) return;
      S.msgs = []; go("chat"); msgUnsub = api.onMessages(S.cur, m => { S.msgs = m; if (S.scr === "chat") { const v = $("#msg")?.value || ""; render(); const i = $("#msg"); if (i) { i.value = v; } } }, fail); break;
    case "create": if (needUser("Чтобы создать событие")) return; S.draft = newDraft(); go("create1"); break;
    case "pick": d.cat = k; render(true); break;
    case "next": go("create2"); break;
    case "max": d.max = Math.max(2, Math.min(100, d.max + Number(k))); render(true); break;
    case "rep": d.repeat = k; render(true); break;
    case "publish": await publish(); break;
  }
});

async function publish() {
  const d = S.draft, E = {};
  if (!d.title.trim()) E.title = 1;
  if (d.placeId === "custom") { if (!d.placeName.trim()) E.placeName = 1; if (d.lat == null) E.pin = 1; }
  const startAt = new Date(d.date + "T" + (d.time || "00:00")).getTime();
  if (!d.date || isNaN(startAt) || startAt < Date.now() - 5 * 60e3) E.date = 1;
  if (Object.keys(E).length) { S.err = E; render(true); return; }
  const p = placeOf(d.placeId);
  const data = { title: d.title.trim(), cat: d.cat, desc: d.desc.trim(), level: d.level.trim() || "любой", placeId: d.placeId,
    placeName: d.placeId === "custom" ? d.placeName.trim() : p.name, room: d.room.trim(), lat: d.placeId === "custom" ? d.lat : null, lng: d.placeId === "custom" ? d.lng : null,
    startAt, repeat: d.repeat, max: d.max, orgUid: myId(), orgName: S.prof?.name || "", orgGroup: S.prof?.group || "", members: [myId()] };
  S.busy = true; render(true);
  try { const id = await api.createEvent(data); S.busy = false; S.cur = id; S.tab = "feed"; S.names[myId()] = S.prof; go("event"); toast("Событие опубликовано в ленте"); }
  catch (err) { S.busy = false; render(true); fail(err); }
}

document.addEventListener("input", e => {
  const t = e.target;
  if (t.id === "q") { S.q = t.value; $("#feedlist").innerHTML = feedList(); }
  else if (t.dataset.d && S.draft) { S.draft[t.dataset.d] = t.value; }
});
document.addEventListener("change", e => {
  const t = e.target;
  if (t.id === "f-place") { S.draft.placeId = t.value; render(true); }
});
document.addEventListener("submit", async e => {
  e.preventDefault();
  const f = e.target.dataset.f;
  if (f === "login") {
    const em = $("#em").value.trim(), pw = $("#pw").value; S.email = em;
    if (!domRe.test(em)) { S.err = { em: 1, msg: em ? "Нужна корпоративная почта на " + ALLOWED_DOMAIN : "Введите корпоративную почту" }; render(); return; }
    if (api.live && pw.length < 6) { S.err = { pw: 1, msg: S.mode === "up" ? "Пароль — не короче 6 символов" : "Введите пароль" }; render(); return; }
    S.busy = true; S.err = {}; render();
    try { S.mode === "up" ? await api.signUp(em, pw) : await api.signIn(em, pw); S.busy = false; }
    catch (err) { S.busy = false; S.err = { msg: authMsg(err) }; render(); console.error(err); }
  }
  if (f === "setup") {
    const name = $("#nm").value.trim(); if (!name) { S.err = { nm: 1 }; render(true); return; }
    const p = { name, group: $("#gr").value.trim(), interests: [...app.querySelectorAll("[data-a=int].on")].map(b => b.dataset.k) };
    try { await api.saveProfile(myId(), p); S.prof = p; S.names[myId()] = p; const first = S.scr === "setup" && !S.hadProfile; S.hadProfile = true; go(first ? "feed" : "profile"); if (first) toast("Добро пожаловать, " + name.split(" ")[0] + "!"); }
    catch (err) { fail(err); }
  }
  if (f === "send") {
    const i = $("#msg"), v = i.value.trim(); if (!v) return; i.value = "";
    try { await api.send(S.cur, { uid: myId(), name: S.prof?.name || "Участник", text: v }); } catch (err) { fail(err); i.value = v; }
  }
});

/* ---------- запуск ---------- */
async function boot() {
  try { api = LIVE ? await firebaseBackend() : localBackend(); }
  catch (err) { S.err = { fatal: "Не удалось загрузить Firebase." }; S.scr = "error"; render(); console.error(err); return; }
  api.onEvents(list => {
    S.events = list.filter(e => Array.isArray(e.members) && typeof e.startAt === "number"); S.loaded = true;
    if (["event", "my"].includes(S.scr)) { render(true); if (S.scr === "event") loadNames(evById(S.cur)); return; }
    const fl = $("#feedlist"); if (fl) fl.innerHTML = feedList();
    drawMarkers();
  }, err => { console.error(err); toast("Не удалось загрузить события"); });
  api.onAuth(async u => {
    S.user = u;
    if (!u) { S.prof = null; if (!S.guest) go("login"); else if (S.scr === "boot") go("feed"); return; }
    S.guest = false;
    if (!u.verified) { go("verify"); return; }
    await afterLogin();
  });
}
async function afterLogin() {
  // Свежий токен с отметкой «почта подтверждена» нужен правилам базы, иначе чтение профиля запрещено.
  let prof, lastErr = null;
  for (let i = 0; i < 3; i++) {
    try { await api.freshToken(); prof = await api.getProfile(S.user.uid); lastErr = null; break; }
    catch (err) { lastErr = err; console.warn("Профиль не загрузился, пробую ещё раз", err); await sleep(1200); }
  }
  if (lastErr) { S.err = { fatal: "Не удалось загрузить ваш профиль (" + (lastErr.code || lastErr.message) + "). Выйдите и войдите снова." }; S.scr = "error"; render(); return; }
  S.prof = prof; S.hadProfile = Boolean(prof); S.names[S.user.uid] = prof;
  if (!prof) go("setup"); else if (["boot", "login", "verify", "setup", "error"].includes(S.scr)) go("feed"); else render(true);
}
boot();
