import { createClient } from "@supabase/supabase-js";

export const SUPABASE_URL = "https://ysboeqnrnxjcaoboesqd.supabase.co";
export const SUPABASE_KEY = "sb_publishable_mPcgu8DdvvDWczROaI_izw_lKD092eZ";
export const MAIL = "sohbet.app";
export const sb = createClient(SUPABASE_URL, SUPABASE_KEY);

export interface Profile {
  id: string;
  username: string;
  avatar_url?: string | null;
  role?: string;
  banned?: boolean;
  gc_access?: boolean;
  bio?: string | null;
  banner?: string | null;
  banner_media?: string | null;
  created_at?: string;
  last_seen?: string | null;
}

export interface ChatMessage {
  id: number;
  sender: string;
  receiver?: string | null;
  group_id?: string | null;
  kind: "text" | "image" | "video" | "audio" | "sticker" | "poll";
  body?: string;
  media_url?: string | null;
  reply_to?: number | null;
  created_at: string;
  edited_at?: string | null;
  _pending?: boolean;
  _sending?: boolean;
  _localId?: string;
  _localUrl?: string;
  _localThumbUrl?: string;
}

export interface GroupInfo {
  id: string;
  name: string;
  owner: string;
  avatar_url?: string | null;
}

export const $ = <T extends Element = HTMLElement>(s: string): T | null => document.querySelector<T>(s);
export const E = <K extends keyof HTMLElementTagNameMap>(
  t: K,
  c?: string,
  x?: string | null
): HTMLElementTagNameMap[K] => {
  const e = document.createElement(t);
  if (c) e.className = c;
  if (x != null) e.textContent = x;
  return e;
};

export const okUrl = (u?: string | null): u is string =>
  typeof u === "string" && u.startsWith(SUPABASE_URL + "/storage/");

export function toast(t: string): void {
  const e = E("div", "toast", t);
  document.body.appendChild(e);
  setTimeout(() => e.remove(), 3500);
}

export const isOfflineErr = (err: unknown): boolean => {
  if (typeof navigator !== "undefined" && !navigator.onLine) return true;
  if (err instanceof TypeError) return true;
  const msg = String((err as { message?: string })?.message || err || "");
  return /failed to fetch|network|fetch|load failed|timeout|err_internet|offline/i.test(msg);
};

/* ---- SİMGELER ---- */
export const IC: Record<string, string> = {
  send: '<line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/>',
  mic: '<path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="23"/>',
  img: '<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/>',
  vid: '<rect x="2" y="6" width="14" height="12" rx="2.5"/><polygon points="22 7 16 12 22 17 22 7"/>',
  back: '<polyline points="15 18 9 12 15 6"/>',
  x: '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
  set: '<line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/>',
  plus: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
  check: '<polyline points="20 6 9 17 4 12"/>',
  sticker: '<path d="M21 12a9 9 0 1 1-9-9 9 9 0 0 1 9 9z"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/><line x1="9" y1="9" x2="9.01" y2="9"/><line x1="15" y1="9" x2="15.01" y2="9"/>',
  chat: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1"/>',
  more: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
  poll: '<line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/>',
  reply: '<polyline points="9 14 4 9 9 4"/><path d="M20 20v-7a4 4 0 0 0-4-4H4"/>',
  fwd: '<polyline points="15 14 20 9 15 4"/><path d="M4 20v-7a4 4 0 0 1 4-4h12"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
  pin: '<path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/>',
  copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  sel: '<polyline points="9 11 12 14 22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>',
  trash: '<polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 14"/>',
  wifiOff: '<line x1="2" y1="2" x2="22" y2="22"/><path d="M8.5 16.5a5 5 0 0 1 7 0"/><path d="M5 13a10 10 0 0 1 5.17-2.62"/><path d="M10.71 5.05A16 16 0 0 1 22.58 9"/><path d="M1.42 9a15.9 15.9 0 0 1 4.7-2.88"/><line x1="12" y1="20" x2="12.01" y2="20"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>'
};

export const ico = (n: string, s = 22): string =>
  '<svg width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + (IC[n] || "") + "</svg>";

/* ---- JENNIE RUBY ÖZEL DISCORD EFEKTLERİ ---- */
export const isJR = (u?: Profile | null): boolean =>
  !!(u && String(u.username || "").trim().toLowerCase() === "jennieruby");

export const JR_DECO =
  '<svg class="avd" viewBox="0 0 120 120" fill="none" aria-hidden="true">' +
  '<defs><linearGradient id="jrg" x1="10" y1="10" x2="110" y2="110" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#ffffff"/><stop offset="48%" stop-color="#ebe1ff"/><stop offset="100%" stop-color="#c9b4ff"/></linearGradient>' +
  '<radialGradient id="jrfill" cx="35%" cy="30%" r="70%"><stop offset="0%" stop-color="#ffffff" stop-opacity=".96"/><stop offset="55%" stop-color="#dfd2ff" stop-opacity=".86"/><stop offset="100%" stop-color="#b69eff" stop-opacity=".72"/></radialGradient></defs>' +
  '<circle cx="60" cy="60" r="44.5" stroke="url(#jrg)" stroke-width="2.4"/>' +
  '<circle class="jrv" cx="60" cy="60" r="44.5" stroke="#ffffff" stroke-width="2.8" stroke-linecap="round"/>' +
  '<path d="M36 22C49 12 72 13 85 24C97 34 102 52 98 68M24 44C18 59 21 77 32 89C43 101 61 105 76 100" stroke="url(#jrg)" stroke-width="2.1" stroke-linecap="round"/>' +
  '<path d="M44 17C53 8 68 8 76 17C67 21 53 21 44 17Z" fill="url(#jrfill)" stroke="#fff" stroke-width="1.2"/>' +
  '<path d="M98 46C108 53 109 67 100 76C95 67 94 55 98 46Z" fill="url(#jrfill)" stroke="#fff" stroke-width="1.2"/>' +
  '<path d="M22 44C12 52 12 66 21 74C25 65 26 53 22 44Z" fill="url(#jrfill)" stroke="#fff" stroke-width="1.2"/>' +
  '<g transform="translate(88 30)"><circle r="11" fill="url(#jrfill)" stroke="#fff" stroke-width="1.5"/><path d="M-7 -2C-4 -8 5 -8 7 -1C8 4 3 8 -2 7C-6 6 -8 1 -5 -2C-2 -5 3 -4 4 0C4 3 0 5 -2 3" stroke="#fff" stroke-width="1.4" stroke-linecap="round"/><path d="M-11 4C-16 6 -17 11 -11 11C-8 11 -7 7 -11 4Z" fill="#efe6ff" stroke="#fff" stroke-width="1.1"/></g>' +
  '<g transform="translate(31 89)"><circle r="14" fill="url(#jrfill)" stroke="#fff" stroke-width="1.6"/><path d="M-9 -3C-5 -10 6 -10 9 -2C11 5 4 10 -3 9C-8 8 -10 2 -6 -3C-3 -6 4 -5 5 0C6 4 1 6 -3 4C-5 2 -4 -1 -1 -1" stroke="#fff" stroke-width="1.5" stroke-linecap="round"/><path d="M11 -7C17 -10 20 -5 15 -1C12 1 9 -2 11 -7Z" fill="#efe6ff" stroke="#fff" stroke-width="1.1"/><path d="M-13 -6C-19 -9 -21 -3 -16 0C-13 2 -10 -1 -13 -6Z" fill="#efe6ff" stroke="#fff" stroke-width="1.1"/></g>' +
  '<g transform="translate(84 91)"><circle r="10.5" fill="url(#jrfill)" stroke="#fff" stroke-width="1.5"/><path d="M-6 -2C-3 -7 4 -7 6 -1C7 4 3 7 -2 6C-6 5 -7 1 -4 -2C-2 -4 3 -3 3 0C4 3 0 4 -2 2" stroke="#fff" stroke-width="1.3" stroke-linecap="round"/></g>' +
  '<path class="jrs" d="M19 19L21 25L27 27L21 29L19 35L17 29L11 27L17 25Z" fill="#fff"/>' +
  '<path class="jrs jrs2" d="M101 16L102.4 20L106.4 21.4L102.4 22.8L101 26.8L99.6 22.8L95.6 21.4L99.6 20Z" fill="#fff"/>' +
  '<path class="jrs jrs2" d="M102 82L103.3 85.5L106.8 86.8L103.3 88.1L102 91.6L100.7 88.1L97.2 86.8L100.7 85.5Z" fill="#fff"/>' +
  "</svg>";

export function jrProfileFx(): HTMLDivElement {
  const fx = E("div", "pffx");
  const petals = [
    { x: "14%", sz: 22, dur: "3.7s", del: "0s", dx1: "26px", dx2: "-16px", r0: "-15deg", r1: "105deg", r2: "220deg" },
    { x: "46%", sz: 18, dur: "3.2s", del: ".7s", dx1: "-22px", dx2: "18px", r0: "20deg", r1: "140deg", r2: "265deg" },
    { x: "76%", sz: 24, dur: "4.1s", del: ".3s", dx1: "-28px", dx2: "14px", r0: "10deg", r1: "-115deg", r2: "-235deg" },
    { x: "30%", sz: 16, dur: "3.5s", del: "1.6s", dx1: "20px", dx2: "-14px", r0: "-30deg", r1: "95deg", r2: "210deg" },
    { x: "64%", sz: 20, dur: "3.9s", del: "2.1s", dx1: "-18px", dx2: "24px", r0: "35deg", r1: "155deg", r2: "280deg" },
    { x: "88%", sz: 17, dur: "3.4s", del: "1.2s", dx1: "-24px", dx2: "10px", r0: "-10deg", r1: "-120deg", r2: "-245deg" },
    { x: "20%", sz: 19, dur: "4.2s", del: "2.6s", dx1: "24px", dx2: "-12px", r0: "15deg", r1: "130deg", r2: "250deg" }
  ];
  petals.forEach((p, idx) => {
    const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    s.setAttribute("class", "jrp");
    s.setAttribute("viewBox", "0 0 24 34");
    s.style.cssText = `--x:${p.x};--sz:${p.sz}px;--dur:${p.dur};--del:${p.del};--dx1:${p.dx1};--dx2:${p.dx2};--r0:${p.r0};--r1:${p.r1};--r2:${p.r2}`;
    s.innerHTML = `<defs><linearGradient id="jrp${idx}" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="55%" stop-color="#e5d8ff"/><stop offset="100%" stop-color="#bba6f7"/></linearGradient></defs><path d="M12 2C19 7 22 17 17 26C14 30 11 32 10 32C9 32 6 29 5 24C2 15 6 7 12 2Z" fill="url(#jrp${idx})" stroke="#fff" stroke-width="1"/><path d="M12 5C11 13 11 21 10 29" stroke="#fff" stroke-opacity=".75" stroke-width="1" stroke-linecap="round"/>`;
    fx.appendChild(s);
  });
  [
    { x: "12%", y: "14%", sz: 6, dur: "2.8s", del: ".2s" },
    { x: "28%", y: "26%", sz: 4, dur: "3.3s", del: "1.1s" },
    { x: "52%", y: "12%", sz: 7, dur: "3.1s", del: ".5s" },
    { x: "71%", y: "22%", sz: 5, dur: "2.9s", del: "1.7s" },
    { x: "86%", y: "16%", sz: 6, dur: "3.5s", del: ".9s" },
    { x: "40%", y: "34%", sz: 5, dur: "3.0s", del: "2.2s" },
    { x: "82%", y: "38%", sz: 4, dur: "2.7s", del: "1.4s" }
  ].forEach(m => {
    const d = E("i", "jrm");
    d.style.cssText = `--x:${m.x};--y:${m.y};--sz:${m.sz}px;--dur:${m.dur};--del:${m.del}`;
    fx.appendChild(d);
  });
  return fx;
}

/* ---- TERCİHLER ---- */
export const WP = [
  "",
  "linear-gradient(160deg,#cfe3ff,#f3e7ff)",
  "linear-gradient(160deg,#ffe5d0,#ffd1e8)",
  "linear-gradient(160deg,#d6f5e3,#d0ecff)",
  "linear-gradient(160deg,#1b2a4a,#3b2a5e)",
  "linear-gradient(160deg,#0f2027,#2c5364)",
  "#000"
];
export const COLORS = ["#0a84ff", "#bf5af2", "#ff375f", "#ff9f0a", "#30d158", "#64d2ff", "#ff453a", "#3a3a3c"];
export const P = { theme: "auto", wp: 0, wpImg: "", color: COLORS[0], shape: "r", perf: "auto" };
try { Object.assign(P, JSON.parse(localStorage.getItem("prefs") || "{}")) } catch { }

export function applyPrefs(): void {
  const r = document.documentElement.style;
  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  document.documentElement.dataset.theme = P.theme;
  document.documentElement.classList.toggle("lite", P.perf === "on" || (P.perf === "auto" && !!mem && mem <= 3));
  const h = P.color.replace("#", "");
  const l = (parseInt(h.slice(0, 2), 16) * 0.3 + parseInt(h.slice(2, 4), 16) * 0.59 + parseInt(h.slice(4, 6), 16) * 0.11) / 255;
  r.setProperty("--mine", P.color);
  r.setProperty("--mineOn", l > 0.6 ? "#111" : "#fff");
  r.setProperty("--rad", P.shape === "r" ? "22px" : "8px");
  r.setProperty("--wp", P.wpImg ? 'url("' + P.wpImg + '") center/cover' : WP[P.wp] || "var(--bg)");
}
export function savePrefs(): void {
  try { localStorage.setItem("prefs", JSON.stringify(P)) } catch { toast("Ayar kaydedilemedi (yer yok)") }
  applyPrefs();
}
applyPrefs();

export function av(u?: Profile | null, label?: string): HTMLElement {
  let el: HTMLElement;
  if (u && okUrl(u.avatar_url)) {
    const img = E("img", "av");
    img.src = u.avatar_url;
    img.alt = "";
    img.decoding = "async";
    el = img;
  } else {
    el = E("div", "av", (label || (u && u.username) || "?").slice(0, 1).toUpperCase());
  }
  if (isJR(u)) {
    const w = E("div", "avw");
    w.appendChild(el);
    w.insertAdjacentHTML("beforeend", JR_DECO);
    return w;
  }
  return el;
}

export const extOf = (f: { name?: string; type: string }): string =>
  ((f.name && f.name.includes(".") ? f.name.split(".").pop() : f.type.split("/")[1] || "bin") || "bin")
    .split(";")[0]
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .slice(0, 5) || "bin";

export async function shrink(f: File | Blob, max: number, q: number): Promise<File | Blob> {
  if (!f.type.startsWith("image/") || f.type === "image/gif") return f;
  try {
    const bm = await createImageBitmap(f);
    const k = Math.min(1, max / Math.max(bm.width, bm.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bm.width * k);
    c.height = Math.round(bm.height * k);
    c.getContext("2d")!.drawImage(bm, 0, 0, c.width, c.height);
    return await new Promise(r => c.toBlob(b => r(b ? new File([b], "p.jpg", { type: "image/jpeg" }) : f), "image/jpeg", q));
  } catch {
    return f;
  }
}

export const thumbOf = (u: string): string => u.replace(/\.[a-z0-9]+$/i, "_t.jpg");
export const hasT = (u: string): boolean => /-t\.[a-z0-9]+$/i.test(u);

export async function upload(userId: string, file: File | Blob, thumb?: Blob | null, tag?: string): Promise<string> {
  const rand = crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36);
  const fObj = file as { name?: string; type: string };
  const base = userId + "/" + Date.now() + "-" + rand.replace(/-/g, "") + (thumb ? "-t" : "") + (tag || "");
  const path = base + "." + extOf(fObj);
  const st = sb.storage.from("media");
  const { error } = await st.upload(path, file, { contentType: (file.type || "application/octet-stream").split(";")[0] });
  if (error) throw error;
  if (thumb) await st.upload(base + "_t.jpg", thumb, { contentType: "image/jpeg" });
  return st.getPublicUrl(path).data.publicUrl;
}

export function vthumb(f: Blob): Promise<Blob | null> {
  return new Promise(res => {
    const v = document.createElement("video");
    const u = URL.createObjectURL(f);
    let done = false;
    const end = (b: Blob | null) => { if (done) return; done = true; URL.revokeObjectURL(u); res(b) };
    v.muted = true; v.playsInline = true; v.preload = "metadata"; v.src = u;
    v.onloadeddata = () => { v.currentTime = Math.min(0.1, (v.duration || 1) / 2) };
    v.onseeked = () => {
      try {
        const k = Math.min(1, 360 / Math.max(v.videoWidth, v.videoHeight));
        const c = document.createElement("canvas");
        c.width = Math.round(v.videoWidth * k);
        c.height = Math.round(v.videoHeight * k);
        c.getContext("2d")!.drawImage(v, 0, 0, c.width, c.height);
        c.toBlob(b => end(b), "image/jpeg", 0.7);
      } catch { end(null) }
    };
    v.onerror = () => end(null);
    setTimeout(() => end(null), 5000);
  });
}

/* ---- ALT PENCERELER ---- */
export const closeSheet = (instant?: boolean): void => {
  document.querySelectorAll(".ov").forEach(e => {
    if (instant === true) { e.remove(); return }
    if (e.classList.contains("out")) return;
    e.classList.add("out");
    setTimeout(() => e.remove(), 290);
  });
};

export function mkSheet(): HTMLDivElement {
  closeSheet(true);
  const o = E("div", "ov"), s = E("div", "sh");
  o.onclick = e => { if (e.target === o) closeSheet() };
  let y0 = 0, dy = 0, dr = false;
  s.addEventListener("touchstart", e => { y0 = e.touches[0].clientY; dy = 0; dr = s.scrollTop <= 0 }, { passive: true });
  s.addEventListener("touchmove", e => {
    if (!dr) return;
    dy = e.touches[0].clientY - y0;
    if (dy > 0) {
      if (e.cancelable) e.preventDefault();
      s.style.animation = "none";
      s.style.transition = "none";
      s.style.transform = "translateY(" + dy + "px)";
      o.style.background = "rgba(0,0,0," + Math.max(0, 0.4 * (1 - dy / 420)) + ")";
    } else {
      dy = 0;
      if (s.scrollTop > 0) dr = false;
    }
  }, { passive: false });
  s.addEventListener("touchend", () => {
    if (!dr || dy <= 0) return;
    s.style.transition = "transform .32s var(--sp)";
    if (dy > 110) {
      s.style.transform = "translateY(105%)";
      o.style.transition = "opacity .25s";
      o.style.opacity = "0";
      setTimeout(() => closeSheet(), 230);
    } else {
      s.style.transform = "";
      o.style.background = "";
    }
  }, { passive: true });
  o.appendChild(s);
  document.body.appendChild(o);
  return s;
}

export function sheet(title: string | null, items: Array<{ t: string; d?: number; f?: () => void }>): void {
  const s = mkSheet();
  if (title) s.appendChild(E("div", "mu", title));
  items.concat([{ t: "Vazgeç" }]).forEach(i => {
    const b = E("button", "shb" + (i.d ? " dng" : ""), i.t);
    b.onclick = () => { closeSheet(); if (i.f) i.f() };
    s.appendChild(b);
  });
}

export function seg(
  label: string,
  opts: Array<[string, string]>,
  cur: string,
  pick: (v: string) => void
): HTMLDivElement {
  const w = E("div"), r = E("div", "seg");
  w.appendChild(E("div", "sg", label));
  opts.forEach(([v, t]) => {
    const b = E("button", v === cur ? "on" : "", t);
    b.onclick = () => {
      pick(v);
      [...r.children].forEach(c => c.classList.remove("on"));
      b.classList.add("on");
    };
    r.appendChild(b);
  });
  w.appendChild(r);
  return w;
}
