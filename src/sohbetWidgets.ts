import qrcode from "qrcode-generator";
import {
  $,
  COLORS,
  E,
  GroupInfo,
  P,
  Profile,
  WP,
  av,
  closeSheet,
  hasT,
  ico,
  isJR,
  jrProfileFx,
  mkSheet,
  okUrl,
  savePrefs,
  sb,
  seg,
  sheet,
  shrink,
  thumbOf,
  toast,
  upload
} from "./sohbetCore";
import { isPWAInstalled, triggerPWAInstall } from "./pwa";

export interface WidgetHost {
  getMe: () => { id: string } | null;
  getProfs: () => Record<string, Profile>;
  loadProfs: () => Promise<void>;
  loadGroups: () => Promise<void>;
  renderList: () => void;
  renderTop: () => void;
  closeChat: () => void;
  openChat: (id: string) => void;
  sendPayload: (m: { kind: "audio" | "sticker"; file?: Blob; audioTag?: string; stickerUrl?: string }) => Promise<void>;
  isOwner: () => boolean;
  canManage: () => boolean;
  staff: () => boolean;
  myRole: () => string;
  badge: (u: Profile) => HTMLSpanElement | null;
  actLine: (u: Profile, pre?: string) => HTMLSpanElement;
  addExtra: (id: string) => void;
  authMsg: (x: unknown) => string;
}

/* ---- AFİŞ: foto / video (önizleme + konumlandırma + süre seçimi) ---- */
const BN_MAXSEG = 10, BN_MINSEG = 1, BN_VMAX = 40 * 1048576, BN_IMAX = 15 * 1048576;
const clampN = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const numOr = (v: unknown, d: number) => (typeof v === "number" && isFinite(v) ? v : d);

export function bnData(u?: Profile | null) {
  let d: Record<string, unknown> | null = null;
  try { d = JSON.parse((u && u.banner_media) || "null") } catch { }
  if (!d || typeof d !== "object" || !okUrl(d.u as string) || (d.t !== "i" && d.t !== "v")) return null;
  const s = clampN(numOr(d.s, 0), 0, 36000);
  let e = numOr(d.e, 0);
  e = e > s ? Math.min(e, s + 60) : 0;
  return {
    u: d.u as string,
    t: d.t as "i" | "v",
    s,
    e,
    x: clampN(numOr(d.x, 50), 0, 100),
    y: clampN(numOr(d.y, 50), 0, 100),
    z: clampN(numOr(d.z, 1), 1, 4)
  };
}

export function bnRm(meId: string, val?: string | null): void {
  let d: { u?: string } | null = null;
  try { d = JSON.parse(val || "null") } catch { }
  if (!d || !okUrl(d.u) || !d.u.includes("/media/" + meId + "/")) return;
  const p = decodeURIComponent(d.u.slice(d.u.indexOf("/media/") + 7));
  sb.storage.from("media").remove(hasT(d.u) ? [p, thumbOf(p)] : [p]);
}

function bnLoop(
  v: HTMLVideoElement,
  gs: () => number,
  ge: () => number,
  tick?: (t: number) => void,
  hold?: () => boolean
): void {
  if (!(ge() > gs())) { v.loop = true; return }
  let on = false;
  const vAny = v as HTMLVideoElement & { requestVideoFrameCallback?: (cb: () => void) => number };
  const nxt = () => (vAny.requestVideoFrameCallback ? vAny.requestVideoFrameCallback(step) : requestAnimationFrame(step));
  const step = () => {
    if (!v.isConnected) { on = false; return }
    const s = gs(), e = ge();
    if (!(hold && hold()) && (v.currentTime >= e - 0.04 || v.currentTime < s - 0.5)) v.currentTime = s;
    if (tick) tick(v.currentTime);
    nxt();
  };
  v.addEventListener("loadeddata", () => { if (!on) { on = true; nxt() } });
  v.addEventListener("ended", () => {
    if (!(hold && hold())) {
      v.currentTime = gs();
      v.play().catch(() => { });
    }
  });
  if (v.readyState >= 2 && !on) { on = true; nxt() }
}

function bnMedia(d: NonNullable<ReturnType<typeof bnData>>, still: boolean): HTMLElement {
  const sty = <T extends HTMLElement>(m: T): T => {
    m.className = "bnm";
    m.style.setProperty("--bx", d.x + "%");
    m.style.setProperty("--by", d.y + "%");
    m.style.setProperty("--bz", String(d.z));
    return m;
  };
  const poster = d.t === "v" && hasT(d.u) ? thumbOf(d.u) : "";
  if (d.t === "i" || (still && poster)) {
    const m = sty(E("img"));
    m.alt = ""; m.decoding = "async"; m.draggable = false;
    m.src = d.t === "i" ? d.u : poster;
    return m;
  }
  const v = sty(E("video"));
  v.muted = true; v.defaultMuted = true; v.playsInline = true; v.autoplay = !still;
  v.disablePictureInPicture = true;
  v.setAttribute("muted", ""); v.setAttribute("playsinline", "");
  v.preload = still ? "metadata" : "auto";
  if (poster) v.poster = poster;
  v.src = d.u + "#t=" + d.s;
  if (!still) bnLoop(v, () => d.s, () => d.e);
  return v;
}

export function bnFill(bn: HTMLElement, u: Profile, col: string): void {
  bn.style.background = col || "var(--mine)";
  const d = bnData(u);
  if (!d) return;
  const lite = document.documentElement.classList.contains("lite");
  const m = bnMedia(d, lite);
  bn.appendChild(m);
  if (m instanceof HTMLVideoElement && !lite) {
    const go = () => m.play().catch(() => { });
    m.addEventListener("loadeddata", go, { once: true });
    go();
  }
}

function bnPoster(file: Blob, t: number): Promise<Blob | null> {
  return new Promise(res => {
    const v = document.createElement("video"), u = URL.createObjectURL(file);
    let done = false;
    const end = (b: Blob | null) => { if (done) return; done = true; URL.revokeObjectURL(u); res(b) };
    v.muted = true; v.playsInline = true; v.preload = "auto"; v.src = u;
    v.onloadeddata = () => { v.currentTime = Math.max(t, 0.05) };
    v.onseeked = () => {
      try {
        const k = Math.min(1, 720 / Math.max(v.videoWidth, v.videoHeight));
        const c = document.createElement("canvas");
        c.width = Math.round(v.videoWidth * k); c.height = Math.round(v.videoHeight * k);
        c.getContext("2d")!.drawImage(v, 0, 0, c.width, c.height);
        c.toBlob(b => end(b), "image/jpeg", 0.78);
      } catch { end(null) }
    };
    v.onerror = () => end(null);
    setTimeout(() => end(null), 6000);
  });
}

async function bnFilm(file: Blob, host: HTMLElement, dur: number, n: number): Promise<void> {
  const v = document.createElement("video"), u = URL.createObjectURL(file);
  v.muted = true; v.playsInline = true; v.preload = "auto"; v.src = u;
  try {
    await new Promise<void>((res, rej) => {
      v.onloadeddata = () => res();
      v.onerror = () => rej();
      setTimeout(() => rej(), 6000);
    });
    for (let i = 0; i < n; i++) {
      if (!host.isConnected) break;
      await new Promise<void>(res => {
        const to = setTimeout(res, 1800);
        v.onseeked = () => { clearTimeout(to); res() };
        v.currentTime = Math.min(Math.max(dur - 0.05, 0), ((i + 0.5) / n) * dur);
      });
      const c = document.createElement("canvas"), W = 96, H = 124;
      const k = Math.max(W / v.videoWidth, H / v.videoHeight);
      c.width = W; c.height = H;
      c.getContext("2d")!.drawImage(v, (W - v.videoWidth * k) / 2, (H - v.videoHeight * k) / 2, v.videoWidth * k, v.videoHeight * k);
      host.appendChild(c);
    }
  } catch { } finally {
    URL.revokeObjectURL(u); v.removeAttribute("src"); v.load();
  }
}

const bnFmt = (t: number) => Math.floor(t / 60) + ":" + String(Math.floor(t % 60)).padStart(2, "0");

export function bnEdit(host: WidgetHost, file: File): void {
  const me = host.getMe();
  if (!me) return;
  const isV = file.type.startsWith("video/");
  if (!isV && !file.type.startsWith("image/")) { toast("Sadece fotoğraf veya video seçebilirsin"); return }
  if (isV && file.size > BN_VMAX) { toast("Video en fazla 40 MB olabilir"); return }
  if (!isV && file.size > BN_IMAX) { toast("Fotoğraf en fazla 15 MB olabilir"); return }
  if (file.type === "image/gif" && file.size > 8 * 1048576) { toast("GIF en fazla 8 MB olabilir"); return }

  const mine = host.getProfs()[me.id];
  const s = mkSheet();
  const url = URL.createObjectURL(file);
  s.classList.add("bne");
  const st = { s: 0, e: 0, dur: 0, x: 50, y: 50, z: 1, vw: 0, vh: 0, drag: 0 };
  const stopT = (el: HTMLElement) =>
    ["touchstart", "touchmove"].forEach(t => el.addEventListener(t, e => e.stopPropagation(), { passive: true }));

  const m = E(isV ? "video" : "img", "bnm");
  const bn = E("div", "pbn"), lens = E("div", "bnv-lens"), hint = E("div", "bnv-hint", "Sürükleyerek konumlandır");
  const setVars = () => {
    m.style.setProperty("--bx", st.x + "%");
    m.style.setProperty("--by", st.y + "%");
    m.style.setProperty("--bz", String(st.z));
  };
  setVars(); bn.style.background = "var(--mine)";

  if (m instanceof HTMLVideoElement) {
    m.muted = true; m.defaultMuted = true; m.playsInline = true;
    m.setAttribute("muted", ""); m.setAttribute("playsinline", "");
    m.preload = "auto"; m.disablePictureInPicture = true; m.src = url;
  } else {
    m.alt = ""; m.draggable = false; m.src = url;
    m.onload = () => { st.vw = m.naturalWidth; st.vh = m.naturalHeight };
  }
  bn.append(m, lens, hint); stopT(bn);
  const a = av(mine); a.classList.add(isJR(mine) ? "pavw" : "pav");
  const bd = E("div", "pbd"), nm = E("div", "pnm", mine?.username || "");
  const bg = mine ? host.badge(mine) : null;
  if (bg) nm.appendChild(bg);
  bd.append(a, nm);
  const card = E("div", "bnv"); card.append(bn, bd, E("div", "bnv-sheen"), E("div", "bnv-rim"));
  setTimeout(() => hint.classList.add("off"), 4200);

  let px0 = 0, py0 = 0, bx0 = 50, by0 = 50, pid = -1;
  const lensAt = (e: PointerEvent) => {
    const r = bn.getBoundingClientRect();
    lens.style.left = e.clientX - r.left + "px";
    lens.style.top = e.clientY - r.top + "px";
  };
  bn.addEventListener("pointerdown", e => {
    if (e.button) return;
    pid = e.pointerId;
    try { bn.setPointerCapture(pid) } catch { }
    px0 = e.clientX; py0 = e.clientY; bx0 = st.x; by0 = st.y;
    lensAt(e); lens.classList.add("on"); hint.classList.add("off");
  });
  bn.addEventListener("pointermove", e => {
    if (e.pointerId !== pid) return;
    lensAt(e); if (!st.vw) return;
    const r = bn.getBoundingClientRect();
    const k = Math.max(r.width / st.vw, r.height / st.vh);
    const ox = st.vw * k * st.z - r.width, oy = st.vh * k * st.z - r.height;
    if (ox > 1) st.x = clampN(bx0 - ((e.clientX - px0) / ox) * 100, 0, 100);
    if (oy > 1) st.y = clampN(by0 - ((e.clientY - py0) / oy) * 100, 0, 100);
    setVars();
  });
  const endP = (e: PointerEvent) => { if (e.pointerId !== pid) return; pid = -1; lens.classList.remove("on") };
  bn.addEventListener("pointerup", endP); bn.addEventListener("pointercancel", endP);

  const zr = E("input", "bnr"); zr.type = "range"; zr.min = "1"; zr.max = "3"; zr.step = "0.01"; zr.value = "1"; stopT(zr);
  const zp = () => zr.style.setProperty("--p", ((st.z - 1) / 2) * 100 + "%");
  zr.oninput = () => { st.z = +zr.value; setVars(); zp() }; zp();
  const zrow = E("div", "bnz"); zrow.append(E("b", "", "Yakınlaştır"), zr);

  const ok = E("button", "shb bnok", "Afişi kaydet");
  const ch = E("button", "shb", "Başka dosya");
  const no = E("button", "shb", "Vazgeç");
  const rr = E("div", "bne-r");
  const fi = E("input"); fi.type = "file"; fi.accept = "image/*,video/*"; fi.hidden = true;
  fi.onchange = e => { const f = (e.target as HTMLInputElement).files?.[0]; (e.target as HTMLInputElement).value = ""; if (f) bnEdit(host, f) };
  ch.onclick = () => fi.click(); no.onclick = () => closeSheet(); rr.append(ch, no);
  s.append(E("div", "bne-t", "Afiş önizleme"), E("div", "mu bne-s", isV ? "Afişte görünecek bölümü ve dönecek saniyeleri seç." : "Afişte görünecek bölümü seç."), card, zrow, ok, rr, fi);

  if (m instanceof HTMLVideoElement) {
    m.onloadedmetadata = () => {
      st.vw = m.videoWidth; st.vh = m.videoHeight; st.dur = m.duration || 0;
      if (!(st.dur > 0)) return;
      st.s = 0; st.e = Math.min(st.dur, BN_MAXSEG);
      const tr = E("div", "bnt"), strip = E("div", "bnt-f"), dl = E("div", "bnt-d l"), dr = E("div", "bnt-d r");
      const win = E("div", "bnt-w"), hl = E("div", "bnt-h l"), hr = E("div", "bnt-h r"), ph = E("div", "bnt-p");
      const lbL = E("span"), lbR = E("span"), lb = E("div", "bnt-l"), mn = Math.min(BN_MINSEG, st.dur);
      win.append(hl, hr); tr.append(strip, dl, dr, win, ph); lb.append(lbL, lbR); stopT(tr);
      s.insertBefore(tr, ok); s.insertBefore(lb, ok);

      const lay = () => {
        const d = st.dur;
        win.style.left = (st.s / d) * 100 + "%"; win.style.width = ((st.e - st.s) / d) * 100 + "%";
        dl.style.width = (st.s / d) * 100 + "%"; dr.style.width = (1 - st.e / d) * 100 + "%";
        lbL.textContent = bnFmt(st.s) + " – " + bnFmt(st.e);
        lbR.textContent = (st.e - st.s).toFixed(1).replace(/\.0$/, "") + " sn afişte döner";
      };
      const tpos = (ev: PointerEvent) => { const r = tr.getBoundingClientRect(); return clampN((ev.clientX - r.left) / r.width, 0, 1) * st.dur };
      const seek = (t: number) => { try { if (m.fastSeek) m.fastSeek(t); else m.currentTime = t } catch { } };
      const grab = (el: HTMLElement, kind: "l" | "r" | "w") => {
        let t0 = 0, s0 = 0, e0 = 0, id = -1;
        el.addEventListener("pointerdown", ev => {
          if (ev.button) return;
          ev.stopPropagation(); ev.preventDefault(); id = ev.pointerId;
          try { el.setPointerCapture(id) } catch { }
          st.drag = 2; t0 = tpos(ev); s0 = st.s; e0 = st.e;
          el.classList.add("on"); if (kind !== "w") win.classList.add("on"); m.pause();
        });
        el.addEventListener("pointermove", ev => {
          if (ev.pointerId !== id) return;
          const d = tpos(ev) - t0;
          if (kind === "l") { st.s = clampN(s0 + d, 0, e0 - mn); st.e = Math.min(e0, st.s + BN_MAXSEG) }
          else if (kind === "r") { st.e = clampN(e0 + d, s0 + mn, st.dur); st.s = Math.max(s0, st.e - BN_MAXSEG) }
          else { const len = e0 - s0; st.s = clampN(s0 + d, 0, st.dur - len); st.e = st.s + len }
          lay(); seek(kind === "r" ? Math.max(st.s, st.e - 0.05) : st.s);
        });
        const up = (ev: PointerEvent) => {
          if (ev.pointerId !== id) return;
          id = -1; st.drag = 0; el.classList.remove("on"); win.classList.remove("on");
          m.currentTime = st.s; m.play().catch(() => { });
        };
        el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
      };
      grab(hl, "l"); grab(hr, "r"); grab(win, "w"); lay();
      bnLoop(m, () => st.s, () => st.e, t => { ph.style.left = clampN(t / st.dur, 0, 1) * 100 + "%" }, () => st.drag === 2);
      m.currentTime = 0; m.play().catch(() => { });
      bnFilm(file, strip, st.dur, 8);
    };
  }

  ok.onclick = async () => {
    if (isV && !(st.dur > 0)) { toast("Video okunamadı"); return }
    ok.disabled = ch.disabled = no.disabled = true; ok.textContent = "Yükleniyor…";
    let up: string | null = null;
    try {
      if (isV) up = await upload(me.id, file, await bnPoster(file, st.s));
      else up = await upload(me.id, await shrink(file, 1280, 0.85));
      const val = JSON.stringify({ u: up, t: isV ? "v" : "i", s: isV ? +st.s.toFixed(2) : 0, e: isV ? +st.e.toFixed(2) : 0, x: +st.x.toFixed(1), y: +st.y.toFixed(1), z: +st.z.toFixed(2) });
      const old = host.getProfs()[me.id]?.banner_media;
      const { error } = await sb.from("profiles").update({ banner_media: val }).eq("id", me.id);
      if (error) throw error;
      bnRm(me.id, old); await host.loadProfs();
      if ($("#pgp.on")) drawProfile(host);
      showProfile(host, host.getProfs()[me.id]);
      toast("Afiş güncellendi");
    } catch (x) {
      if (up) bnRm(me.id, JSON.stringify({ u: up }));
      ok.disabled = ch.disabled = no.disabled = false; ok.textContent = "Afişi kaydet";
      toast(/banner_media|column|schema/i.test((x as { message?: string })?.message || "") ? "Önce banner_media SQL'ini çalıştır" : "Afiş yüklenemedi");
    }
  };
  const iv = setInterval(() => {
    if (!s.isConnected) {
      clearInterval(iv); URL.revokeObjectURL(url);
      if (m instanceof HTMLVideoElement) { m.pause(); m.removeAttribute("src"); m.load() }
    }
  }, 800);
}

/* ---- PROFİL & AYARLAR ---- */
export function gav(n: string, url?: string | null): HTMLElement {
  if (okUrl(url)) {
    const i = E("img", "av"); i.src = url; i.alt = ""; i.decoding = "async"; return i;
  }
  const d = E("div", "av", n.slice(0, 1).toUpperCase());
  d.style.background = "#5e5ce6"; d.style.color = "#fff";
  return d;
}

function avPick(host: WidgetHost, u: Profile): HTMLLabelElement {
  const me = host.getMe()!;
  const lb = E("label"), a = av(u), pf = E("input");
  a.classList.add(isJR(u) ? "pavw" : "pav");
  if (!isJR(u)) a.style.marginTop = "0";
  lb.style.cssText = "display:block;width:88px;cursor:pointer;margin-top:-44px;position:relative;z-index:2";
  pf.type = "file"; pf.accept = "image/*"; pf.hidden = true; lb.append(a, pf);
  pf.onchange = async e => {
    const f = (e.target as HTMLInputElement).files?.[0]; if (!f) return;
    try {
      toast("Yükleniyor…");
      const url = await upload(me.id, await shrink(f, 512, 0.8));
      const { error } = await sb.from("profiles").update({ avatar_url: url }).eq("id", me.id);
      if (error) throw error;
      await host.loadProfs(); host.renderList(); drawProfile(host);
    } catch { toast("Fotoğraf yüklenemedi") }
  };
  return lb;
}

export function drawProfile(host: WidgetHost): void {
  const me = host.getMe(), profs = host.getProfs();
  const hEl = $("#pbody"), u = me && profs[me.id];
  if (!hEl || !u) return;
  const col = /^#[0-9a-f]{6}$/i.test(u.banner || "") ? u.banner! : "";
  const card = E("div", "pcard"), bn = E("div", "pbn"), bd = E("div", "pbd");
  bnFill(bn, u, col);
  const nm = E("div", "pnm", u.username), bg = host.badge(u);
  if (bg) nm.appendChild(bg);
  const ed = E("button", "shb", "Profili düzenle");
  ed.onclick = () => showProfile(host, host.getProfs()[me.id]);
  bd.append(avPick(host, u), nm, E("div", "mu", u.bio || "Hakkında yazısı yok"), ed);
  card.append(bn, bd);
  if (isJR(u)) card.appendChild(jrProfileFx());
  hEl.replaceChildren(card);
  [...hEl.children].forEach((c, i) => { c.classList.add("rise"); (c as HTMLElement).style.animationDelay = i * 80 + "ms" });
}

export function showProfile(
  host: WidgetHost,
  u?: Profile | null,
  extraActions?: { isBlocked: (id: string) => boolean; toggleBlock: (id: string) => void; adm: (fn: string, args: Record<string, unknown>, ok: string) => void }
): void {
  const me = host.getMe();
  if (!u || !me) return;
  const s = mkSheet(); s.classList.add("pf");
  const isMe = u.id === me.id, col = /^#[0-9a-f]{6}$/i.test(u.banner || "") ? u.banner! : "";
  const bn = E("div", "pbn"); bnFill(bn, u, col);
  const bd = E("div", "pbd"), a = av(u);
  a.classList.add(isJR(u) ? "pavw" : "pav");
  const nm = E("div", "pnm", u.username), bg = host.badge(u);
  if (bg) nm.appendChild(bg);
  const card = E("div", "pcd");
  card.append(
    E("div", "mu", "HAKKINDA"),
    E("div", "", u.bio || "Henüz bir şey yazılmamış."),
    E("div", "mu pt", "ÜYELİK TARİHİ"),
    E("div", "", u.created_at ? new Date(u.created_at).toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" }) : "-")
  );
  bd.append(a, nm);
  if (u.banned) bd.appendChild(E("div", "err", "Bu hesap banlı"));
  bd.appendChild(card); s.append(bn, bd);
  if (isJR(u)) s.appendChild(jrProfileFx());

  if (isMe) {
    const bi = E("input", "fld"); bi.placeholder = "Hakkımda"; bi.maxLength = 150; bi.value = u.bio || "";
    const cs = E("div", "seg"); let pick = col, clr = false; const hasM = !!bnData(u);
    COLORS.forEach(c => {
      const b = E("button", "sw" + (c === col ? " on" : "")); b.style.background = c;
      b.onclick = () => {
        pick = c; bn.style.background = c;
        if (hasM) { clr = true; bn.querySelectorAll(".bnm").forEach(x => x.remove()) }
        [...cs.children].forEach(x => x.classList.remove("on")); b.classList.add("on");
      };
      cs.appendChild(b);
    });
    const sv = E("button", "shb", "Profili kaydet");
    sv.onclick = async () => {
      const { error } = await sb.from("profiles").update({ bio: bi.value.trim().slice(0, 150), banner: pick || null, ...(clr ? { banner_media: null } : {}) }).eq("id", me.id);
      if (error) { toast("Kaydedilemedi"); return }
      if (clr) bnRm(me.id, u.banner_media);
      await host.loadProfs(); if ($("#pgp.on")) drawProfile(host);
      showProfile(host, host.getProfs()[me.id], extraActions);
    };
    const bf = E("input"); bf.type = "file"; bf.accept = "image/*,video/*"; bf.hidden = true;
    bf.onchange = e => { const f = (e.target as HTMLInputElement).files?.[0]; (e.target as HTMLInputElement).value = ""; if (f) bnEdit(host, f) };
    const bp = E("button", "shb", hasM ? "Afişi değiştir (foto / video)" : "Afişe foto veya video ekle");
    bp.onclick = () => bf.click();
    bd.append(E("div", "sg", "Profilini düzenle"), bi, E("div", "sg", "Afiş rengi"), cs, E("div", "sg", "Afiş fotoğrafı / videosu"), bp, bf);
    if (hasM) {
      const br = E("button", "shb dng", "Afiş fotoğrafını / videosunu kaldır");
      br.onclick = async () => {
        const { error } = await sb.from("profiles").update({ banner_media: null }).eq("id", me.id);
        if (error) { toast("Kaldırılamadı"); return }
        bnRm(me.id, u.banner_media); await host.loadProfs();
        if ($("#pgp.on")) drawProfile(host);
        showProfile(host, host.getProfs()[me.id], extraActions);
        toast("Afiş kaldırıldı");
      };
      bd.appendChild(br);
    }
    bd.appendChild(sv);
  } else if (extraActions) {
    const mb = E("button", "shb", "Mesaj gönder");
    mb.onclick = () => { host.addExtra(u.id); host.getProfs()[u.id] = u; closeSheet(); host.openChat(u.id) };
    bd.appendChild(mb);
    const bk = E("button", "shb" + (extraActions.isBlocked(u.id) ? "" : " dng"), extraActions.isBlocked(u.id) ? "Engeli kaldır" : "Engelle");
    bk.onclick = () => { closeSheet(); extraActions.toggleBlock(u.id) };
    bd.appendChild(bk);
    const r = host.myRole(), isReg = !u.role || u.role === "user" || u.role === "member", can = host.staff() && (r === "owner" || r === "developer" ? u.role !== "owner" : isReg);
    if (can) {
      const bb = E("button", "shb dng", u.banned ? "Banı kaldır" : "Banla");
      bb.onclick = () => extraActions.adm("admin_set_ban", { target: u.id, flag: !u.banned }, "Güncellendi");
      const db = E("button", "shb dng", "Hesabı sil");
      db.onclick = () => sheet("Hesap kalıcı olarak silinsin mi?", [{ t: "Evet, sil", d: 1, f: () => extraActions.adm("admin_delete_user", { target: u.id }, "Hesap silindi") }]);
      bd.append(bb, db);
    }
  }
}

export function openQR(): void {
  const s = mkSheet(), cv = E("canvas", "qrc"), tm = E("p", "mu"), er = E("p", "err");
  const nw = E("button", "shb", "Yeni QR oluştur"), cl = E("button", "shb", "Linki kopyala");
  s.append(E("div", "sg", "QR davet"), E("p", "mu", "5 dakika geçerli, tek kişi kullanabilir. Okutan kişi doğrudan kayıt ekranına düşer."), cv, tm, er, nw, cl);
  let end = 0, link = "", iv = 0;
  const tick = () => {
    if (!document.body.contains(cv)) { clearInterval(iv); return }
    const l = Math.max(0, Math.round((end - Date.now()) / 1000));
    tm.textContent = l ? "Kalan süre: " + Math.floor(l / 60) + ":" + String(l % 60).padStart(2, "0") : "Süre doldu. Yeni QR oluştur.";
    cv.style.opacity = l ? "1" : "0.12";
  };
  const make = async () => {
    er.textContent = ""; nw.disabled = true;
    try {
      const r = await sb.rpc("owner_create_qr");
      if (r.error) throw r.error;
      const row = Array.isArray(r.data) ? r.data[0] : r.data;
      link = location.origin + location.pathname + "#davet=" + row.token;
      end = Date.now() + row.seconds * 1000;
      const q = qrcode(0, "M"); q.addData(link); q.make();
      const n = q.getModuleCount(), c = 8, m = 3, sz = (n + m * 2) * c;
      cv.width = cv.height = sz;
      const x = cv.getContext("2d")!; x.fillStyle = "#fff"; x.fillRect(0, 0, sz, sz); x.fillStyle = "#000";
      for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) if (q.isDark(a, b)) x.fillRect((b + m) * c, (a + m) * c, c, c);
      cv.classList.remove("rev"); void cv.offsetWidth; cv.classList.add("rev");
      clearInterval(iv); iv = window.setInterval(tick, 1000); tick();
    } catch (x) {
      er.textContent = "QR oluşturulamadı: " + ((x as { message?: string }).message || "internet yok mu? SQL çalıştırıldı mı?");
    }
    nw.disabled = false;
  };
  nw.onclick = make;
  cl.onclick = () => {
    if (link && navigator.clipboard) navigator.clipboard.writeText(link).then(() => toast("Link kopyalandı")).catch(() => toast("Kopyalanamadı"));
  };
  make();
}

export async function openInvite(): Promise<void> {
  const s = mkSheet(), i = E("input", "fld"), er = E("p", "err"), sv = E("button", "shb", "Kodu kaydet"), cp = E("button", "shb", "Kodu kopyala");
  i.autocapitalize = "off"; i.placeholder = "davet kodu";
  s.append(E("div", "sg", "Davet kodu"), E("p", "mu", "Kayıt olacak kişilere bu kodu ver. Kod sızarsa buradan değiştir."), i, er, sv, cp);
  const qb = E("button", "shb", "QR davet oluştur (5 dk geçerli)"); qb.onclick = openQR; s.appendChild(qb);
  const { data, error } = await sb.rpc("owner_get_invite");
  if (error) er.textContent = "Kod okunamadı. Davet kodu SQL'i çalıştırıldı mı?"; else i.value = data || "";
  sv.onclick = async () => {
    const { error: e2 } = await sb.rpc("owner_set_invite", { new_code: i.value });
    if (e2) { er.textContent = "Kaydedilemedi: " + e2.message; return }
    er.textContent = ""; toast("Kod güncellendi");
  };
  cp.onclick = () => { if (navigator.clipboard) navigator.clipboard.writeText(i.value).then(() => toast("Kopyalandı")).catch(() => toast("Kopyalanamadı")) };
}

export function openPass(authMsg: (x: unknown) => string): void {
  const s = mkSheet(), i = E("input", "fld"), er = E("p", "err"), b = E("button", "shb", "Kaydet");
  s.append(E("div", "sg", "Şifreyi değiştir"));
  i.type = "password"; i.placeholder = "yeni şifre (en az 10 karakter)"; i.autocomplete = "new-password";
  b.onclick = async () => {
    if (i.value.length < 10) { er.textContent = "En az 10 karakter olmalı."; return }
    const { error } = await sb.auth.updateUser({ password: i.value });
    if (error) { er.textContent = authMsg(error); return }
    closeSheet(); toast("Şifre değişti");
  };
  s.append(i, er, b);
}

export function fillSettings(
  host: WidgetHost,
  s: HTMLDivElement,
  tabMode: boolean,
  cb: {
    openProfile: () => void;
    openGC: () => void;
    openRoles: () => void;
    openAdmin: () => void;
  }
): void {
  const me = host.getMe()!;
  const mine = host.getProfs()[me.id];
  if (!tabMode) {
    const top = E("div", "row"); top.style.padding = "0 0 8px";
    const lb = E("label"); lb.style.cursor = "pointer"; lb.appendChild(av(mine));
    const pf = E("input"); pf.type = "file"; pf.accept = "image/*"; pf.hidden = true; lb.appendChild(pf);
    pf.onchange = async e => {
      const f = (e.target as HTMLInputElement).files?.[0]; if (!f) return;
      try {
        toast("Yükleniyor…");
        const url = await upload(me.id, await shrink(f, 512, 0.8));
        const { error } = await sb.from("profiles").update({ avatar_url: url }).eq("id", me.id);
        if (error) throw error;
        await host.loadProfs(); host.renderList(); closeSheet();
      } catch { toast("Fotoğraf yüklenemedi") }
    };
    const nd = E("div"); nd.append(E("b", "", mine ? mine.username : ""), E("span", "mu", "Fotoğrafı değiştirmek için ona dokun"));
    top.append(lb, nd); s.appendChild(top);
  }
  s.appendChild(seg("Tema", [["auto", "Otomatik"], ["light", "Açık"], ["dark", "Koyu"]], P.theme, v => { P.theme = v; savePrefs() }));
  const wr = E("div"); wr.appendChild(E("div", "sg", "Sohbet duvar kağıdı"));
  const wsg = E("div", "seg");
  const mark = () => [...wsg.querySelectorAll(".sw")].forEach((b, i) => b.classList.toggle("on", !P.wpImg && P.wp === i));
  WP.forEach((g, i) => {
    const b = E("button", "sw"); b.style.background = g || "var(--bg)"; b.style.border = "2px solid var(--ln)";
    b.setAttribute("aria-label", "Duvar kağıdı " + (i + 1));
    b.onclick = () => { P.wp = i; P.wpImg = ""; savePrefs(); mark() };
    wsg.appendChild(b);
  });
  wr.appendChild(wsg);
  const gb = E("button", "shb", "Galeriden seç"), gi = E("input"); gi.type = "file"; gi.accept = "image/*"; gi.hidden = true;
  gb.onclick = () => gi.click();
  gi.onchange = async e => {
    const f = (e.target as HTMLInputElement).files?.[0]; if (!f) return;
    const sm = await shrink(f, 900, 0.6), rd = new FileReader();
    rd.onload = () => { P.wpImg = String(rd.result || ""); savePrefs(); toast("Duvar kağıdı ayarlandı") };
    rd.readAsDataURL(sm);
  };
  wr.append(gb, gi); s.appendChild(wr); mark();
  const cr = E("div"); cr.appendChild(E("div", "sg", "Mesaj balonu rengi"));
  const csg = E("div", "seg");
  COLORS.forEach(c => {
    const b = E("button", "sw" + (P.color === c ? " on" : "")); b.style.background = c; b.setAttribute("aria-label", c);
    b.onclick = () => { P.color = c; savePrefs(); [...csg.children].forEach(x => x.classList.remove("on")); b.classList.add("on") };
    csg.appendChild(b);
  });
  cr.appendChild(csg); s.appendChild(cr);
  s.appendChild(seg("Balon şekli", [["r", "Yuvarlak"], ["s", "Köşeli"]], P.shape, v => { P.shape = v; savePrefs() }));
  s.appendChild(seg("Animasyonlar", [["auto", "Otomatik"], ["off", "Tam"], ["on", "Hafif"]], P.perf, v => { P.perf = v; savePrefs() }));
  s.appendChild(E("p", "mu", "Kendi mesajını silmek için üzerine basılı tut. Ayarlar sadece bu cihazda saklanır."));
  if (!tabMode) { const pb = E("button", "shb", "Profilim"); pb.onclick = cb.openProfile; s.appendChild(pb) }
  if (host.canManage()) { const gcb = E("button", "shb", "Genel sohbet"); gcb.onclick = cb.openGC; s.appendChild(gcb) }
  if (host.canManage()) { const rb = E("button", "shb", "Rol yönetimi"); rb.onclick = cb.openRoles; s.appendChild(rb) }
  if (host.staff()) { const ab = E("button", "shb", "Yönetim paneli"); ab.onclick = cb.openAdmin; s.appendChild(ab) }
  if (host.canManage()) { const ib = E("button", "shb", "Davet kodu"); ib.onclick = openInvite; s.appendChild(ib) }
  if (!isPWAInstalled()) {
    const inst = E("button", "shb", "Uygulama olarak yükle");
    inst.onclick = () => { closeSheet(); triggerPWAInstall() };
    s.appendChild(inst);
  }
  const pw = E("button", "shb", "Şifreyi değiştir"); pw.onclick = () => openPass(host.authMsg); s.appendChild(pw);
  const lo = E("button", "shb dng", "Çıkış yap"); lo.onclick = () => { closeSheet(); sb.auth.signOut() }; s.appendChild(lo);
}

/* ---- SESLİ MESAJ: kayıt ve oynatıcı ---- */
let rec: MediaRecorder | null = null, chunks: Blob[] = [], rtimer = 0, rt0 = 0, cancelled = false;
let rctx: AudioContext | null = null, ran: AnalyserNode | null = null, rbuf: Uint8Array<ArrayBuffer> | null = null;
let rlv: number[] = [], rbars: number[] = [], rraf = 0, rlast = 0, rsm = 0;
const RSTEP = 55;

function rwStart(stream: MediaStream): void {
  rlv = []; rbars = []; rsm = 0; rlast = performance.now(); rctx = ran = rbuf = null;
  try {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    rctx = new AC();
    const src = rctx.createMediaStreamSource(stream);
    ran = rctx.createAnalyser(); ran.fftSize = 512; src.connect(ran);
    rbuf = new Uint8Array(ran.fftSize) as Uint8Array<ArrayBuffer>;
  } catch { rctx = ran = null }
  cancelAnimationFrame(rraf);
  rraf = requestAnimationFrame(rwLoop);
}
function rwStop(): void {
  cancelAnimationFrame(rraf); rraf = 0;
  if (rctx) { try { rctx.close() } catch { } }
  rctx = ran = null;
}
function rwLevel(t: number): number {
  if (!ran || !rbuf) return 0.2 + 0.25 * Math.abs(Math.sin(t / 170)) * Math.random();
  ran.getByteTimeDomainData(rbuf);
  let s = 0;
  for (let i = 0; i < rbuf.length; i++) { const d = (rbuf[i] - 128) / 128; s += d * d }
  return Math.min(1, Math.pow(Math.sqrt(s / rbuf.length) * 4.5, 0.75));
}
function rwLoop(t: number): void {
  const cv = $<HTMLCanvasElement>("#rcv");
  if (!rec || !cv) return;
  const n = Math.min(4, Math.floor((t - rlast) / RSTEP));
  if (n > 0) {
    rsm = rsm * 0.45 + rwLevel(t) * 0.55;
    for (let i = 0; i < n; i++) { rbars.push(rsm); rlv.push(rsm) }
    rlast += n * RSTEP;
    if (t - rlast > RSTEP * 4) rlast = t;
    if (rbars.length > 160) rbars.splice(0, rbars.length - 160);
  }
  const dpr = Math.min(2, devicePixelRatio || 1), W = cv.clientWidth, H = cv.clientHeight;
  if (W && H) {
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) {
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    }
    const g = cv.getContext("2d")!, bw = 3 * dpr, st = 6 * dpr, w = cv.width, h = cv.height;
    const fr = Math.min(1, (t - rlast) / RSTEP);
    g.clearRect(0, 0, w, h); g.fillStyle = "#ff453a";
    const bar = (x: number, hh: number, a: number) => {
      g.globalAlpha = a; g.beginPath();
      if (g.roundRect) g.roundRect(x, (h - hh) / 2, bw, hh, bw / 2); else g.rect(x, (h - hh) / 2, bw, hh);
      g.fill();
    };
    let k = 0;
    for (let i = rbars.length - 1; i >= 0; i--, k++) {
      const x = w - bw - (k + fr) * st; if (x < -bw) break;
      const hh = Math.max(3 * dpr, rbars[i] * h * 0.92) * (k === 0 ? 0.4 + 0.6 * fr : 1);
      bar(x, hh, Math.max(0.14, Math.min(1, x / (w * 0.55))));
    }
    for (; ; k++) { const x = w - bw - (k + fr) * st; if (x < -bw) break; bar(x, 3 * dpr, 0.18) }
    g.globalAlpha = 1;
  }
  rraf = requestAnimationFrame(rwLoop);
}
function rwTag(): string {
  const n = 36, L = rlv.length;
  if (L < 2) return "";
  let mx = 0.08; for (const v of rlv) mx = Math.max(mx, v);
  let s = "";
  for (let i = 0; i < n; i++) {
    const a = Math.floor((i * L) / n), b = Math.max(a + 1, Math.floor(((i + 1) * L) / n));
    let sum = 0, pk = 0;
    for (let j = a; j < b && j < L; j++) { sum += rlv[j]; pk = Math.max(pk, rlv[j]) }
    s += Math.max(0, Math.min(35, Math.round(((sum / (b - a)) * 0.5 + pk * 0.5) / mx * 35))).toString(36);
  }
  return "-w" + Math.max(1, Math.round((Date.now() - rt0) / 1000)) + "-" + s;
}

export async function startRec(host: WidgetHost): Promise<void> {
  if (rec) return;
  if (!navigator.mediaDevices || !window.MediaRecorder) { toast("Bu tarayıcı ses kaydını desteklemiyor"); return }
  try {
    const st = await navigator.mediaDevices.getUserMedia({ audio: true });
    rec = new MediaRecorder(st); chunks = []; cancelled = false;
    rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data) };
    rec.onstop = async () => {
      clearInterval(rtimer); st.getTracks().forEach(t => t.stop()); rwStop();
      const r = rec!, tag = rwTag(), gone = cancelled || !chunks.length, rb = $("#rb");
      if (rb) { rb.classList.add(gone ? "rbx" : "rbs"); await new Promise(z => setTimeout(z, gone ? 240 : 190)) }
      rec = null;
      if (rb) { rb.style.display = "none"; rb.classList.remove("rbx", "rbs", "rbin") }
      const c = $("#cmp"); if (c) { c.style.display = "flex"; c.classList.remove("gin"); void c.offsetWidth; c.classList.add("gin") }
      if (gone) return;
      const blob = new Blob(chunks, { type: r.mimeType || "audio/webm" });
      await host.sendPayload({ kind: "audio", file: blob, audioTag: tag });
    };
    rec.start(); rt0 = Date.now();
    const rtm = $("#rtm"); if (rtm) rtm.textContent = "0:00";
    const rb = $("#rb"), cmp = $("#cmp");
    if (cmp) cmp.style.display = "none";
    if (rb) { rb.style.display = "flex"; rb.classList.remove("rbin"); void rb.offsetWidth; rb.classList.add("rbin") }
    rtimer = window.setInterval(() => {
      const s = Math.floor((Date.now() - rt0) / 1000);
      const tEl = $("#rtm"); if (tEl) tEl.textContent = Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
      if (s >= 120) stopRec(false);
    }, 250);
    rwStart(st);
  } catch { toast("Mikrofon izni verilmedi. Tarayıcıdan mikrofon izni ver.") }
}

export function stopRec(cancel: boolean): void {
  if (!rec || rec.state === "inactive") return;
  cancelled = cancel;
  rec.stop();
}

interface VoiceSub { box: HTMLElement; upd: () => void }
interface VoiceState { a: HTMLAudioElement | null; dur: number; subs: Set<VoiceSub>; fx: boolean }
const vst = new Map<string, VoiceState>();
let vcur: VoiceState | null = null, vrate = 1, vraf = 0;
const vfmt = (s: number) => { s = Math.max(0, Math.round(s || 0)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0") };

function vinfo(url: string, tagHint?: string) {
  const base = url.split("#")[0];
  const m = /-w(\d+)-([0-9a-z]{36})(?:\.[a-z0-9]+)?$/i.exec(tagHint || base);
  if (m) return { base, dur: +m[1], pk: [...m[2].toLowerCase()].map(c => 0.12 + (0.88 * parseInt(c, 36)) / 35) };
  let h = 2166136261;
  for (let i = 0; i < base.length; i++) { h ^= base.charCodeAt(i); h = Math.imul(h, 16777619) }
  h = h || 1;
  const r = () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return (h >>> 0) / 4294967296 };
  const pk: number[] = []; let v = 0.5;
  for (let i = 0; i < 36; i++) {
    v = Math.max(0.2, Math.min(1, v + (r() - 0.5) * 0.9));
    pk.push(Math.max(0.14, v * (0.55 + 0.45 * Math.sin(((i + 2) / 40) * Math.PI))));
  }
  return { base, dur: 0, pk };
}
function vall(S: VoiceState) { S.subs.forEach(o => (o.box.isConnected ? o.upd() : S.subs.delete(o))) }
function vtick() {
  if (vraf) return;
  const f = () => {
    vraf = 0; let any = false;
    for (const S of vst.values()) if (S.a && !S.a.paused && !S.a.ended) { any = true; vall(S) }
    if (any) vraf = requestAnimationFrame(f);
  };
  vraf = requestAnimationFrame(f);
}
function vfix(S: VoiceState) {
  const a = S.a; if (!a || S.dur) return;
  if (isFinite(a.duration) && a.duration > 0) { S.dur = a.duration; vall(S); return }
  S.fx = true;
  const back = () => {
    if (isFinite(a.duration) && a.duration > 0) {
      a.removeEventListener("durationchange", back); S.dur = a.duration; S.fx = false; a.currentTime = 0; vall(S);
    }
  };
  a.addEventListener("durationchange", back);
  try { a.currentTime = 1e7 } catch { S.fx = false }
}
const vio = "IntersectionObserver" in window
  ? new IntersectionObserver(es => es.forEach(e => {
    if (e.isIntersecting) {
      vio!.unobserve(e.target);
      const t = e.target as HTMLElement & { _vl?: () => void };
      if (t._vl) t._vl();
    }
  }), { rootMargin: "200px" })
  : null;

export function voiceUI(url: string, tagHint?: string): HTMLDivElement {
  const inf = vinfo(url, tagHint);
  let S = vst.get(inf.base);
  if (!S) { S = { a: null, dur: inf.dur, subs: new Set(), fx: false }; vst.set(inf.base, S) }
  const box = E("div", "vm") as HTMLDivElement & { _vl?: () => void };
  const pb = E("button", "vp"), wv = E("div", "vwv"), tm = E("span", "vt"), sp = E("button", "vsp");
  pb.type = sp.type = "button"; pb.setAttribute("aria-label", "Oynat");
  pb.innerHTML = '<svg class="i1" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.4-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z"/></svg><svg class="i2" viewBox="0 0 24 24" fill="currentColor"><rect x="6.5" y="5" width="4" height="14" rx="1.4"/><rect x="13.5" y="5" width="4" height="14" rx="1.4"/></svg>';
  const mk = (c: string) => {
    const d = E("div", c);
    inf.pk.forEach(p => { const i = E("i"); i.style.setProperty("--h", p.toFixed(3)); d.appendChild(i) });
    return d;
  };
  wv.append(mk("vb"), mk("vb hi"), E("span", "vk"));
  const vc = E("div", "vtc"); vc.append(tm, sp); box.append(pb, wv, vc);

  let seeking = false, skp = 0;
  const dur = () => { const a = S!.a; return a && isFinite(a.duration) && a.duration > 0 ? a.duration : S!.dur };
  const upd = () => {
    const a = S!.a, d = dur(), c = a && !S!.fx ? a.currentTime : 0, playing = !!(a && !a.paused && !a.ended);
    box.style.setProperty("--pg", ((seeking ? skp : d ? Math.min(1, c / d) : 0) * 100).toFixed(2) + "%");
    box.classList.toggle("on", playing || c > 0.05);
    pb.classList.toggle("pl", playing);
    pb.classList.toggle("ld", !!(playing && a!.readyState < 3));
    pb.setAttribute("aria-label", playing ? "Duraklat" : "Oynat");
    tm.textContent = vfmt(seeking ? skp * d : playing || c > 0.05 ? c : d);
    sp.textContent = vrate + "×";
  };
  S.subs.add({ box, upd });
  const ensure = () => {
    if (S!.a) return S!.a;
    const a = new Audio(); a.preload = "metadata"; a.src = inf.base; S!.a = a;
    a.addEventListener("loadedmetadata", () => vfix(S!));
    a.addEventListener("durationchange", () => { if (!S!.fx && isFinite(a.duration) && a.duration > 0) S!.dur = a.duration; vall(S!) });
    a.addEventListener("play", () => { vtick(); vall(S!) });
    ["pause", "waiting", "playing", "seeked"].forEach(ev => a.addEventListener(ev, () => vall(S!)));
    a.addEventListener("ended", () => { a.currentTime = 0; vall(S!) });
    a.addEventListener("error", () => { toast("Sesli mesaj açılamadı"); vall(S!) });
    return a;
  };
  pb.onclick = () => {
    const a = ensure();
    if (!a.paused && !a.ended) { a.pause(); return }
    if (vcur && vcur !== S && vcur.a) vcur.a.pause();
    vcur = S!; a.playbackRate = vrate; a.preload = "auto";
    a.play().catch(() => toast("Sesli mesaj oynatılamadı")); upd(); vtick();
  };
  sp.onclick = () => {
    vrate = vrate === 1 ? 1.5 : vrate === 1.5 ? 2 : 1;
    vst.forEach(o => { if (o.a) o.a.playbackRate = vrate; vall(o) });
  };
  const pos = (e: PointerEvent) => { const r = wv.getBoundingClientRect(); return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) };
  wv.addEventListener("touchstart", e => e.stopPropagation(), { passive: true });
  wv.addEventListener("pointerdown", e => {
    if (e.button) return;
    seeking = true; skp = pos(e);
    try { wv.setPointerCapture(e.pointerId) } catch { }
    box.classList.add("sk"); upd();
  });
  wv.addEventListener("pointermove", e => { if (seeking) { skp = pos(e); upd() } });
  const fin = (ok: boolean) => {
    if (!seeking) return; seeking = false; box.classList.remove("sk");
    const d = dur();
    if (ok && d) {
      const a = ensure(), t = skp * d;
      const go = () => { try { a.currentTime = t } catch { } vall(S!) };
      if (a.readyState >= 1) go(); else a.addEventListener("loadedmetadata", go, { once: true });
    }
    upd();
  };
  wv.addEventListener("pointerup", () => fin(true));
  wv.addEventListener("pointercancel", () => fin(false));
  upd();
  box._vl = () => { if (!S!.dur) { ensure(); vall(S!) } };
  if (vio) vio.observe(box); else box._vl();
  return box;
}

/* ---- ÇIKARTMA DÜZENLEYİCİ & SEÇİCİ ---- */
let stk: Array<{ id: number; user_id: string; url: string }> = [];
let stkL: string | null = null;
const STC = ["#ffffff", "#000000", "#ffd60a", "#ff453a", "#30d158", "#0a84ff", "#bf5af2", "#ff375f"];

export function resetStickersCache(): void { stk = []; stkL = null }

async function stkLoad(meId: string): Promise<void> {
  const { data, error } = await sb.from("stickers").select("*").eq("user_id", meId).order("created_at", { ascending: false }).limit(60);
  if (!error) { stk = (data || []) as typeof stk; stkL = meId }
}

async function stkPut(meId: string, full: File): Promise<void> {
  const th = await shrink(full, 200, 0.7);
  const url = await upload(meId, full, th !== full ? th : null);
  const { data, error } = await sb.from("stickers").insert({ user_id: meId, url }).select().single();
  if (error) throw error;
  stk.unshift(data as (typeof stk)[number]);
}

function stkEdit(meId: string, src: Blob): Promise<boolean> {
  return createImageBitmap(src).then(
    b0 =>
      new Promise(res => {
        let bm: ImageBitmap | HTMLCanvasElement = b0;
        const m0 = Math.max(b0.width, b0.height);
        if (m0 > 2000) {
          const k0 = 2000 / m0, c0 = document.createElement("canvas");
          c0.width = Math.round(b0.width * k0); c0.height = Math.round(b0.height * k0);
          const x0 = c0.getContext("2d")!; x0.imageSmoothingQuality = "high"; x0.drawImage(b0, 0, 0, c0.width, c0.height);
          if (b0.close) b0.close();
          bm = c0;
        }
        const iw = bm.width, ih = bm.height, mn = Math.min(iw, ih), dpr = Math.min(2, devicePixelRatio || 1);
        const ov = E("div", "sted"), bar = E("div", "stbar"), wr = E("div", "stcv"), cv = E("canvas"), pn = E("div", "stpn");
        const g = cv.getContext("2d")!;
        const cn = E("button", "ib"), sv = E("button", "ib go"), md = E("div", "seg"), bk = E("button", "on", "Kırp"), bt = E("button", "", "Yazı");
        const m1 = E("div", "stm"), m2 = E("div", "stm");
        const inp = E("input", "fld"), sz = E("input"), zm = E("input"), lt = E("button", "tg on");
        let tc = "#ffffff", oc = "#000000", line = true, tx = 0.5, ty = 0.8, z = 1, cx = iw / 2, cy = ih / 2;
        let mode = 0, Wd = 1, Hd = 1, F = 80, Ft = 80, fx = 0, fy = 0, fyT = 0, dim = 0, act = 0, actT = 0, raf = 0;

        const off = () => document.documentElement.classList.contains("lite") || matchMedia("(prefers-reduced-motion:reduce)").matches;
        const sc = () => (F / mn) * z, hf = () => mn / z / 2;
        const clampP = () => { cx = Math.max(hf(), Math.min(iw - hf(), cx)); cy = Math.max(hf(), Math.min(ih - hf(), cy)) };
        const rr = (c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) => {
          c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
          c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
        };
        const txt = (c: CanvasRenderingContext2D, ox: number, oy: number, S: number) => {
          const t = inp.value.trim(); if (!t) return;
          const fnt = (n: number) => "800 " + n + "px -apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif";
          let n = (S * +sz.value) / 100; c.font = fnt(n);
          const mw = c.measureText(t).width;
          if (mw > S * 0.92) { n *= (S * 0.92) / mw; c.font = fnt(n) }
          c.textAlign = "center"; c.textBaseline = "middle"; c.lineJoin = "round"; c.miterLimit = 2;
          const x = ox + tx * S, y = oy + ty * S;
          if (line) { c.lineWidth = Math.max(2, n * 0.2); c.strokeStyle = oc; c.strokeText(t, x, y) }
          c.fillStyle = tc; c.fillText(t, x, y);
        };
        const draw = () => {
          g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, Wd, Hd);
          const s = sc(); g.imageSmoothingQuality = "high";
          g.drawImage(bm, fx + F / 2 - cx * s, fy + F / 2 - cy * s, iw * s, ih * s);
          const R = F * 0.12;
          g.save(); g.fillStyle = "rgba(0,0,0," + 0.64 * dim + ")"; g.beginPath(); g.rect(0, 0, Wd, Hd); rr(g, fx, fy, F, F, R); g.fill("evenodd"); g.restore();
          if (act > 0.01) {
            g.save(); g.strokeStyle = "rgba(255,255,255," + 0.4 * act + ")"; g.lineWidth = 1; g.beginPath();
            for (let i = 1; i < 3; i++) {
              g.moveTo(fx + (F * i) / 3, fy); g.lineTo(fx + (F * i) / 3, fy + F);
              g.moveTo(fx, fy + (F * i) / 3); g.lineTo(fx + F, fy + (F * i) / 3);
            }
            g.stroke(); g.restore();
          }
          g.save(); g.strokeStyle = "rgba(255,255,255," + (0.55 + 0.35 * act) + ")"; g.lineWidth = 2 + act;
          g.shadowColor = "rgba(255,255,255,.4)"; g.shadowBlur = 10; g.beginPath(); rr(g, fx, fy, F, F, R); g.stroke(); g.restore();
          txt(g, fx, fy, F);
        };
        const step = () => {
          raf = 0; dim += (1 - dim) * 0.12; act += (actT - act) * 0.2; F += (Ft - F) * 0.2; fy += (fyT - fy) * 0.2;
          if (Math.abs(1 - dim) < 0.01) dim = 1;
          if (Math.abs(actT - act) < 0.01) act = actT;
          if (Math.abs(Ft - F) < 0.3) F = Ft;
          if (Math.abs(fyT - fy) < 0.3) fy = fyT;
          fx = (Wd - F) / 2; draw();
          if (dim !== 1 || act !== actT || F !== Ft || fy !== fyT) raf = requestAnimationFrame(step);
        };
        const kick = () => {
          if (off()) { dim = 1; act = actT; F = Ft; fy = fyT; fx = (Wd - F) / 2; draw(); return }
          if (!raf) raf = requestAnimationFrame(step);
        };
        const lay = (snap?: boolean) => {
          Wd = Math.max(1, wr.clientWidth); Hd = Math.max(1, wr.clientHeight);
          cv.width = Wd * dpr; cv.height = Hd * dpr; cv.style.width = Wd + "px"; cv.style.height = Hd + "px";
          const top = bar.offsetHeight + 12, bot = pn.offsetTop - 12, avH = Math.max(80, bot - top);
          Ft = Math.max(80, Math.min(Wd - 36, avH)); fyT = top + (avH - Ft) / 2;
          if (snap) { F = Ft; fy = fyT }
          fx = (Wd - F) / 2; kick(); draw();
        };
        const ro = window.ResizeObserver ? new ResizeObserver(() => lay()) : null;
        const sws = (cur: string, pick: (c: string) => void) => {
          const r = E("div", "seg");
          STC.forEach(c => {
            const b = E("button", "sw" + (c === cur ? " on" : ""));
            b.style.background = c; b.style.boxShadow = "inset 0 0 0 1px #8886";
            b.onclick = () => { pick(c); [...r.children].forEach(x => x.classList.toggle("on", x === b)); draw() };
            r.appendChild(b);
          });
          return r;
        };
        const end = (ok: boolean) => {
          cancelAnimationFrame(raf); if (ro) ro.disconnect();
          ov.classList.add("out"); setTimeout(() => ov.remove(), 280);
          if ("close" in bm && typeof bm.close === "function") bm.close();
          res(ok);
        };
        const setM = (n: number) => {
          mode = n; bk.classList.toggle("on", !n); bt.classList.toggle("on", !!n);
          m1.style.display = n ? "none" : ""; m2.style.display = n ? "" : "none"; lay();
        };
        cn.innerHTML = ico("x"); sv.innerHTML = ico("check");
        cn.setAttribute("aria-label", "Vazgeç"); sv.setAttribute("aria-label", "Kaydet");
        inp.placeholder = "Yazı ekle (boş bırakırsan yazısız olur)"; inp.maxLength = 60; inp.oninput = draw;
        sz.type = "range"; sz.min = "6"; sz.max = "30"; sz.value = "14"; sz.style.cssText = "width:100%;accent-color:var(--mine)"; sz.oninput = draw;
        zm.type = "range"; zm.min = "1"; zm.max = "5"; zm.step = "0.01"; zm.value = "1"; zm.style.cssText = "width:100%;accent-color:var(--mine)";
        zm.oninput = () => { z = +zm.value; clampP(); draw() };
        lt.onclick = () => { line = !line; lt.classList.toggle("on", line); draw() };
        const lr = E("div", "strow"); lr.append(E("span", "", "Yazı çevresi çizgisi"), lt);
        m1.append(E("div", "sg", "Yakınlaştır"), zm, E("div", "mu pt", "Fotoğrafı sürükle, iki parmakla büyüt veya küçült."));
        m2.append(inp, E("div", "sg", "Yazı rengi"), sws(tc, c => tc = c), lr, sws(oc, c => oc = c), E("div", "sg", "Yazı boyutu"), sz, E("div", "mu pt", "Yazıyı taşımak için fotoğrafa dokun"));
        m2.style.display = "none"; md.append(bk, bt); pn.append(md, m1, m2);
        bk.onclick = () => setM(0); bt.onclick = () => setM(1);

        const pts = new Map<number, { x: number; y: number }>(); let pd = 1, z0 = 1;
        const dist = () => { const a = [...pts.values()]; return Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) || 1 };
        const mvT = (e: PointerEvent) => {
          const r = cv.getBoundingClientRect();
          tx = Math.max(0.06, Math.min(0.94, (e.clientX - r.left - fx) / F));
          ty = Math.max(0.06, Math.min(0.94, (e.clientY - r.top - fy) / F));
          draw();
        };
        cv.addEventListener("pointerdown", e => {
          try { cv.setPointerCapture(e.pointerId) } catch { }
          pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); actT = 1; kick();
          if (mode) mvT(e); else if (pts.size === 2) { pd = dist(); z0 = z }
        });
        cv.addEventListener("pointermove", e => {
          const p = pts.get(e.pointerId); if (!p) return;
          const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
          if (mode) { mvT(e); return }
          if (pts.size === 1) { cx -= dx / sc(); cy -= dy / sc() }
          else if (pts.size === 2) { z = Math.max(1, Math.min(5, (z0 * dist()) / pd)); zm.value = String(z) }
          clampP(); draw();
        });
        const upP = (e: PointerEvent) => { pts.delete(e.pointerId); if (!pts.size) { actT = 0; kick() } };
        (["pointerup", "pointercancel"] as const).forEach(t => cv.addEventListener(t, upP));
        cv.addEventListener("wheel", e => {
          if (mode) return;
          e.preventDefault(); z = Math.max(1, Math.min(5, z * (e.deltaY < 0 ? 1.08 : 0.93)));
          zm.value = String(z); clampP(); draw();
        }, { passive: false });
        cn.onclick = () => end(false);
        sv.onclick = async () => {
          sv.disabled = true; sv.style.opacity = "0.5";
          try {
            const sw = mn / z, n = Math.max(64, Math.min(720, Math.round(sw))), o = document.createElement("canvas");
            o.width = o.height = n; const c = o.getContext("2d")!; c.imageSmoothingQuality = "high";
            c.drawImage(bm, cx - sw / 2, cy - sw / 2, sw, sw, 0, 0, n, n); txt(c, 0, 0, n);
            const b = await new Promise<Blob | null>(r => o.toBlob(r, "image/jpeg", 0.88));
            if (!b) throw 0;
            await stkPut(meId, new File([b], "p.jpg", { type: "image/jpeg" }));
            end(true);
          } catch { sv.disabled = false; sv.style.opacity = ""; toast("Eklenemedi. Çıkartma SQL'i çalıştırıldı mı?") }
        };
        bar.append(cn, E("b", "", "Çıkartma"), sv); wr.appendChild(cv); ov.append(wr, bar, pn);
        ov.addEventListener("touchstart", e => e.stopPropagation(), { passive: true });
        document.body.appendChild(ov);
        if (ro) { ro.observe(wr); ro.observe(pn); ro.observe(bar) } else window.addEventListener("resize", () => lay());
        lay(true);
      }),
    () => { toast("Fotoğraf açılamadı"); return false }
  );
}

export async function stkSave(host: WidgetHost, url?: string | null): Promise<void> {
  const me = host.getMe();
  if (!me || !okUrl(url)) return;
  if (stkL !== me.id) await stkLoad(me.id);
  if (stk.length >= 60) { toast("En fazla 60 çıkartma"); return }
  try {
    const b = await fetch(url).then(r => { if (!r.ok) throw 0; return r.blob() });
    if (b.type === "image/gif") { toast("Sadece fotoğraf eklenebilir"); return }
    if (await stkEdit(me.id, b)) toast("Çıkartmalara eklendi");
  } catch { toast("Fotoğraf açılamadı") }
}

function stkDel(host: WidgetHost, x: (typeof stk)[number]): void {
  sheet("Çıkartma silinsin mi?", [{
    t: "Sil",
    d: 1,
    f: async () => {
      const { error } = await sb.from("stickers").delete().eq("id", x.id);
      if (!error) {
        stk = stk.filter(y => y.id !== x.id);
        if (okUrl(x.url)) {
          const p = decodeURIComponent(x.url.slice(x.url.indexOf("/media/") + 7));
          sb.storage.from("media").remove(hasT(x.url) ? [p, thumbOf(p)] : [p]);
        }
      }
      stkOpen(host);
    }
  }]);
}

export async function stkOpen(host: WidgetHost): Promise<void> {
  const me = host.getMe(); if (!me) return;
  const s = mkSheet(), g = E("div", "stg"), add = E("button", "stt add in", "＋"), fi = E("input");
  let first = 1;
  s.appendChild(E("div", "mu", "Çıkartmalar"));
  fi.type = "file"; fi.accept = "image/*"; fi.hidden = true; add.onclick = () => fi.click();
  s.append(fi, g);

  const longPress = (el: HTMLElement, fn: () => void) => {
    let t = 0, x = 0, y = 0; const c = () => clearTimeout(t);
    el.addEventListener("pointerdown", e => { x = e.clientX; y = e.clientY; t = window.setTimeout(fn, 450) });
    el.addEventListener("pointerup", c); el.addEventListener("pointercancel", c);
    el.addEventListener("pointermove", e => { if (Math.abs(e.clientX - x) + Math.abs(e.clientY - y) > 10) c() });
    el.addEventListener("contextmenu", e => { e.preventDefault(); c(); fn() });
  };

  const draw = () => {
    const an = first && stk.length; if (stk.length) first = 0;
    const cells = stk.map((x, k) => {
      const b = E("button", "stt" + (an ? " in" : "")), i = E("img"), t = hasT(x.url);
      if (an) b.style.animationDelay = Math.min(k, 16) * 28 + "ms";
      i.src = t ? thumbOf(x.url) : x.url; i.alt = ""; i.loading = "lazy"; i.decoding = "async";
      if (t) i.onerror = () => { i.onerror = null; i.src = x.url };
      let lp = 0; b.appendChild(i);
      b.onclick = () => { if (!lp) { closeSheet(); host.sendPayload({ kind: "sticker", stickerUrl: x.url }) } lp = 0 };
      longPress(b, () => { lp = 1; stkDel(host, x) });
      return b;
    });
    g.replaceChildren(add, ...cells);
  };
  fi.onchange = async e => {
    const f = (e.target as HTMLInputElement).files?.[0]; (e.target as HTMLInputElement).value = ""; if (!f) return;
    if (!f.type.startsWith("image/") || f.type === "image/gif") { toast("Sadece fotoğraf eklenebilir"); return }
    if (stk.length >= 60) { toast("En fazla 60 çıkartma"); return }
    if (await stkEdit(me.id, f)) draw();
  };
  draw();
  if (stkL !== me.id) { await stkLoad(me.id); if (document.body.contains(g)) draw() }
}

export async function groupInfo(host: WidgetHost, g: GroupInfo): Promise<void> {
  const me = host.getMe()!, profs = host.getProfs();
  const s = mkSheet(), ownG = g.owner === me.id, hd = E("div");
  hd.style.cssText = "display:flex;align-items:center;gap:14px;padding:6px 0 4px";
  const lb = E("label"), ga = gav(g.name, g.avatar_url);
  ga.style.width = ga.style.height = "64px"; lb.style.cursor = ownG ? "pointer" : "default"; lb.appendChild(ga);
  if (ownG) {
    const f = E("input"); f.type = "file"; f.accept = "image/*"; f.hidden = true; lb.appendChild(f);
    f.onchange = async e => {
      const x = (e.target as HTMLInputElement).files?.[0]; if (!x) return;
      try {
        toast("Yükleniyor…");
        const url = await upload(me.id, await shrink(x, 512, 0.8));
        const { error } = await sb.from("groups").update({ avatar_url: url }).eq("id", g.id);
        if (error) throw error;
        await host.loadGroups(); host.renderList(); host.renderTop(); closeSheet(); toast("Grup fotoğrafı değişti");
      } catch { toast("Fotoğraf yüklenemedi") }
    };
  }
  const gn = E("div"); gn.append(E("b", "", g.name), E("div", "mu", ownG ? "Fotoğrafı değiştirmek için ona dokun" : "Grup"));
  hd.append(lb, gn); s.appendChild(hd);
  const { data } = await sb.from("group_members").select("user_id").eq("group_id", g.id);
  (data || []).forEach((x: { user_id: string }) => {
    const u = profs[x.user_id]; if (!u) return;
    const r = E("button", "row"), d = E("div");
    d.append(E("b", "", u.username + (x.user_id === g.owner ? " (kurucu)" : "")));
    r.append(av(u), d); r.onclick = () => showProfile(host, u); s.appendChild(r);
  });
  if (ownG) {
    const i = E("input", "fld"), b = E("button", "shb", "Üye ekle");
    i.placeholder = "kullanıcı adı"; i.autocapitalize = "off";
    b.onclick = async () => {
      const { data: f } = await sb.rpc("find_user", { uname: i.value.trim().toLowerCase() });
      if (!f || !f[0]) { toast("Kullanıcı bulunamadı"); return }
      const { error } = await sb.from("group_members").insert({ group_id: g.id, user_id: f[0].id });
      toast(error ? "Eklenemedi (zaten üye olabilir)" : "Eklendi");
      await host.loadProfs(); closeSheet();
    };
    s.append(i, b);
    const rn = E("input", "fld"), rb = E("button", "shb", "Grup adını değiştir");
    rn.value = g.name; rn.maxLength = 40;
    rb.onclick = async () => {
      const v = rn.value.trim(); if (!v) return;
      const { error } = await sb.from("groups").update({ name: v }).eq("id", g.id);
      if (error) { toast("Ad değişmedi"); return }
      await host.loadGroups(); host.renderList(); host.renderTop(); closeSheet();
    };
    s.append(rn, rb);
  }
  const lv = E("button", "shb dng", ownG || host.staff() ? "Grubu sil" : "Gruptan ayrıl");
  lv.onclick = async () => {
    closeSheet();
    if (ownG || host.staff()) await sb.from("groups").delete().eq("id", g.id);
    else await sb.from("group_members").delete().eq("group_id", g.id).eq("user_id", me.id);
    await host.loadGroups(); host.closeChat(); host.renderList();
  };
  s.appendChild(lv);
}
