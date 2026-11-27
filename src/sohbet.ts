import {
  dequeueMessage,
  enqueueMessage,
  getQueuedMessages,
  QueuedMessage
} from "./offlineQueue";
import {
  $,
  ChatMessage,
  E,
  GroupInfo,
  MAIL,
  Profile,
  av,
  closeSheet,
  hasT,
  ico,
  isOfflineErr,
  mkSheet,
  okUrl,
  sb,
  sheet,
  shrink,
  thumbOf,
  toast,
  upload,
  vthumb
} from "./sohbetCore";
import {
  ContextAction,
  closeLiquidMenus,
  initLiquidGlassPointer,
  openAttachPopover,
  openMsgContextMenu
} from "./sohbetLiquidMenus";
import {
  WidgetHost,
  drawProfile,
  fillSettings,
  gav,
  groupInfo,
  resetStickersCache,
  showProfile,
  startRec,
  stkOpen,
  stkSave,
  stopRec,
  voiceUI
} from "./sohbetWidgets";
import {
  createInstallIconBtn,
  initPWA,
  isPWAInstallable,
  onPWAStateChange,
  triggerPWAInstall
} from "./pwa";

type UserRef = { id: string; email?: string | null };

let app: HTMLElement;
let me: UserRef | null = null;
let profs: Record<string, Profile> = {};
let msgs: ChatMessage[] = [];
let peer = "all";
let mode: "login" | "reg" = "login";
let chan: ReturnType<typeof sb.channel> | null = null;
let poll = 0;
let entering: Promise<void> | null = null;
let built = false;
let pickedAvatar: File | null = null;
let tick = 0;
let groups: GroupInfo[] = [];
const extra = new Set<string>();

const byId = new Map<number, ChatMessage>();
const byTime = (a: ChatMessage, b: ChatMessage) =>
  new Date(a.created_at).getTime() - new Date(b.created_at).getTime() || a.id - b.id;

let greads: Record<string, Record<string, number>> = {};
let hid = new Set<number>();
let sel: Set<number> | null = null;
let selAll = false;
let csel: Set<string> | null = null;
let hist: Record<string, { busy?: number; done?: number }> = {};
let reads: Record<string, number> = {};
let rx: Record<number, Record<string, string>> = {};
let sentRead: Record<string, number> = {};
let replyTo: ChatMessage | null = null;
let chan2: ReturnType<typeof sb.channel> | null = null;
const pins = new Map<number, { message_id: number; pinned_by?: string; created_at: string }>();
const pinMsg = new Map<number, ChatMessage>();
let editing: ChatMessage | null = null;
let pinI = 0;

let typCh: ReturnType<typeof sb.channel> | null = null;
let lastTyp = 0;
let typers: Record<string, number> = {};
let online = new Set<string>();
let chan3: ReturnType<typeof sb.channel> | null = null;
let myRead: Record<string, number> = {};
let prefs: Record<string, { chat_key: string; muted?: boolean }> = {};
let ubase: Record<string, number> | null = null;
let chan4: ReturnType<typeof sb.channel> | null = null;
const pv: Record<number, Record<string, number>> = {};
let blk = new Set<string>();

let shown = 50;
let lastSender: string | null = null;
const rowMap = new Map<string, HTMLButtonElement & { _id?: string; _nb?: HTMLElement; _pre?: HTMLElement; _tm?: HTMLElement; _bd?: HTMLElement; _ns?: string; _bk?: string; _as?: string; _lp?: number }>();
let rlq = 0;
let drawListDone = 0;
let phCache: HTMLButtonElement | null = null;

/* ---- ÇEVRİMDIŞI KUYRUK & ÖNBELLEK ---- */
let tempSeq = 1;
let flushing = false;
const pendingLocalIds = new Set<string>();

const cacheKey = (uid: string) => "sohbet_cache_v1_" + uid;
function saveLocalCache(): void {
  if (!me) return;
  try {
    const serverMsgs = msgs.filter(m => !m._pending).slice(-120);
    localStorage.setItem(
      cacheKey(me.id),
      JSON.stringify({ profs, groups, msgs: serverMsgs })
    );
  } catch { }
}
function loadLocalCache(uid: string): void {
  try {
    const raw = localStorage.getItem(cacheKey(uid));
    if (!raw) return;
    const d = JSON.parse(raw) as { profs?: Record<string, Profile>; groups?: GroupInfo[]; msgs?: ChatMessage[] };
    if (d.profs) profs = d.profs;
    if (d.groups) groups = d.groups;
    if (d.msgs) {
      d.msgs.forEach(m => {
        if (!byId.has(m.id)) {
          byId.set(m.id, m);
          msgs.push(m);
        }
      });
      msgs.sort(byTime);
    }
  } catch { }
}

function updOfflineBar(): void {
  const ch = $("#chat");
  if (!ch) return;
  const pendCount = pendingLocalIds.size;
  let bar = $("#offbar");
  if (navigator.onLine && !pendCount) {
    if (bar) bar.remove();
    return;
  }
  if (!bar) {
    bar = E("div", "off-bar");
    bar.id = "offbar";
    ch.appendChild(bar);
  }
  if (!navigator.onLine) {
    bar.innerHTML =
      ico("wifiOff", 14) +
      "<span>Çevrimdışı" +
      (pendCount ? " · " + pendCount + " mesaj bekliyor" : " · Mesajlar sıraya alınır") +
      "</span>";
  } else {
    bar.innerHTML =
      '<span class="pend-ic pend-spin">' + ico("clock", 14) + "</span>" +
      "<span>" + pendCount + " bekleyen mesaj iletiliyor…</span>";
  }
}

function makePendingMsg(q: QueuedMessage): ChatMessage {
  const localUrl = q.file ? URL.createObjectURL(q.file) : q.stickerUrl || undefined;
  const localThumbUrl = q.thumb ? URL.createObjectURL(q.thumb) : undefined;
  return {
    id: -(Date.now() * 100 + (tempSeq++ % 99)),
    sender: q.userId,
    receiver: q.target.receiver ?? null,
    group_id: q.target.group_id ?? null,
    kind: q.kind,
    body: q.body,
    media_url: localUrl || null,
    reply_to: q.reply_to ?? null,
    created_at: q.created_at,
    _pending: true,
    _sending: q.status === "sending",
    _localId: q.localId,
    _localUrl: localUrl,
    _localThumbUrl: localThumbUrl
  };
}

function removePendingMsg(localId: string): void {
  pendingLocalIds.delete(localId);
  const idx = msgs.findIndex(m => m._localId === localId);
  if (idx >= 0) {
    const m = msgs[idx];
    if (m._localUrl && m._localUrl.startsWith("blob:")) URL.revokeObjectURL(m._localUrl);
    if (m._localThumbUrl && m._localThumbUrl.startsWith("blob:")) URL.revokeObjectURL(m._localThumbUrl);
    byId.delete(m.id);
    msgs.splice(idx, 1);
    const n = $('#msgs [data-id="' + m.id + '"]');
    if (n) n.remove();
  }
  updOfflineBar();
}

function setPendingVisual(localId: string, sending: boolean): void {
  const m = msgs.find(x => x._localId === localId);
  if (!m) return;
  m._sending = sending;
  const b = $('#msgs [data-id="' + m.id + '"]');
  const st = b?.querySelector(".pend-st");
  if (st) {
    st.innerHTML =
      '<span class="pend-ic' + (sending ? " pend-spin" : "") + '">' +
      ico("clock", 12) +
      "</span>" +
      (sending ? "Gönderiliyor" : "Bekliyor");
  }
}

async function restorePendingOutbox(uid: string): Promise<void> {
  const queued = await getQueuedMessages(uid);
  queued.forEach(q => {
    if (pendingLocalIds.has(q.localId)) return;
    pendingLocalIds.add(q.localId);
    const pmObj = makePendingMsg(q);
    byId.set(pmObj.id, pmObj);
    msgs.push(pmObj);
  });
  msgs.sort(byTime);
  updOfflineBar();
}

async function flushOutbox(): Promise<void> {
  if (!me || flushing || !navigator.onLine) return;
  flushing = true;
  let delivered = 0;
  try {
    const uid = me.id;
    const list = await getQueuedMessages(uid);
    for (const item of list) {
      if (!me || me.id !== uid || !navigator.onLine) break;
      setPendingVisual(item.localId, true);
      try {
        let mediaUrl: string | undefined;
        if (item.file) {
          mediaUrl = await upload(uid, item.file, item.thumb || null, item.audioTag || "");
        } else if (item.kind === "sticker" && item.stickerUrl) {
          const resp = await fetch(item.stickerUrl);
          if (!resp.ok) throw new TypeError("Sticker fetch failed");
          const blob = await resp.blob();
          mediaUrl = await upload(uid, blob);
        }

        const row: Record<string, unknown> = {
          sender: uid,
          ...item.target,
          kind: item.kind,
          ...(item.body != null ? { body: item.body } : {}),
          ...(mediaUrl ? { media_url: mediaUrl } : {}),
          ...(item.reply_to ? { reply_to: item.reply_to } : {})
        };
        const { data, error } = await sb.from("messages").insert(row).select().single();
        if (error) throw error;

        await dequeueMessage(item.localId);
        removePendingMsg(item.localId);
        if (data) addMsg(data as ChatMessage);
        delivered++;
      } catch (err) {
        setPendingVisual(item.localId, false);
        if (isOfflineErr(err)) break;
        await dequeueMessage(item.localId);
        removePendingMsg(item.localId);
        renderList();
        toast("Bekleyen mesaj gönderilemedi");
      }
    }
    if (delivered > 0) {
      renderList();
      toast(delivered === 1 ? "Çevrimdışı mesaj iletildi" : delivered + " çevrimdışı mesaj iletildi");
    }
  } finally {
    flushing = false;
    updOfflineBar();
    subUi();
  }
}

/* ---- TEMEL YARDIMCILAR ---- */
const isG = () => peer.startsWith("g:");
const myRole = () => (me && profs[me.id]?.role) || "user";
const staff = () => ["owner", "admin", "developer"].includes(myRole());
const isOwner = () => myRole() === "owner";
const canManage = () => ["owner", "developer"].includes(myRole());
const hasGC = () => canManage() || (me ? profs[me.id]?.gc_access !== false : true);
const banned = () => !!(me && profs[me.id]?.banned);
const tgt = (k: string) => (k.startsWith("g:") ? { group_id: k.slice(2), receiver: null } : k === "all" ? { receiver: null } : { receiver: k });
const target = () => tgt(peer);
const chatKey = (m: ChatMessage) => (m.group_id ? "g:" + m.group_id : m.receiver == null ? "all" : m.sender === me?.id ? m.receiver : m.sender);
const inChat = (m: ChatMessage) => chatKey(m) === peer;
const TF = new Intl.DateTimeFormat("tr-TR", { hour: "2-digit", minute: "2-digit" });
const DF = new Intl.DateTimeFormat("tr-TR", { day: "2-digit", month: "2-digit" });
const hm = (d: string | number | Date) => TF.format(new Date(d));
const ago = (d: string) => {
  const t = new Date(d), n = new Date(), y = new Date(n.getTime() - 864e5);
  return t.toDateString() === n.toDateString() ? "bugün " + hm(t) : t.toDateString() === y.toDateString() ? "dün " + hm(t) : DF.format(t);
};
const prev = (m: ChatMessage) =>
  m.kind === "text" ? m.body || "" : m.kind === "image" ? "Fotoğraf" : m.kind === "video" ? "Video" : m.kind === "poll" ? "Anket" : m.kind === "sticker" ? "Çıkartma" : "Sesli mesaj";
const who = (m: ChatMessage) => (m.sender === me?.id ? "Sen" : profs[m.sender]?.username || "Bilinmeyen");

const RB: Record<string, [string, string, string]> = {
  owner: ["OWNER", "#ffb800", "#1a1200"],
  developer: ["DEVELOPER", "#bf5af2", "#ffffff"],
  admin: ["ADMIN", "#30d158", "#04210d"]
};
function badge(u: Profile): HTMLSpanElement | null {
  const r = u.role ? RB[u.role] : null;
  if (!r) return null;
  const b = E("span", "bdg", r[0]);
  b.style.background = r[1]; b.style.color = r[2];
  return b;
}

const lastMsgOf = (id: string) => {
  let t = 0;
  for (const m of msgs) if (m.sender === id) { const x = +new Date(m.created_at); if (x > t) t = x }
  return t;
};
function actOf(u: Profile): [string, string] {
  if (online.has(u.id)) return ["çevrimiçi", "on"];
  if (u.last_seen) return ["son görülme " + ago(u.last_seen), ""];
  const t = lastMsgOf(u.id);
  return t ? ["son aktif " + ago(new Date(t).toISOString()), ""] : ["aktiflik bilgisi yok", ""];
}
function actLine(u: Profile, pre?: string): HTMLSpanElement {
  const [a, c] = actOf(u);
  return E("span", "mu " + c, (pre ? pre + " · " : "") + a);
}

const host: WidgetHost = {
  getMe: () => me,
  getProfs: () => profs,
  loadProfs,
  loadGroups,
  renderList,
  renderTop,
  closeChat,
  openChat,
  sendPayload,
  isOwner,
  canManage,
  staff,
  myRole,
  badge,
  actLine,
  addExtra: id => extra.add(id),
  authMsg
};

/* ---- GİRİŞ / KAYIT (LİQUİD GLASS EKRANI) ---- */
function authMsg(x: unknown): string {
  const m = ((x as { message?: string })?.message) || "";
  if (/already registered|already been registered/i.test(m)) return "Bu kullanıcı adı alınmış.";
  if (/invalid login/i.test(m)) return "Kullanıcı adı veya şifre yanlış.";
  if (/rate limit|too many/i.test(m)) return "Çok fazla deneme yaptın, biraz bekle.";
  if (/password/i.test(m)) return "Şifre kabul edilmedi: en az 10 karakter olmalı.";
  if (/database error|invite|davet/i.test(m)) return "Davet kodu yanlış ya da kayıtlar kapalı.";
  if (isOfflineErr(x)) return "İnternet bağlantısı yok. Bağlanınca tekrar dene.";
  return "Hata: " + m;
}

let qrInvite: string | null = null;
let qrChecked = 0;
let unsubAuthPWA: (() => void) | null = null;
let unsubHeaderPWA: (() => void) | null = null;

function showAuth(): void {
  built = false; pickedAvatar = null;
  if (unsubHeaderPWA) { unsubHeaderPWA(); unsubHeaderPWA = null }
  if (unsubAuthPWA) { unsubAuthPWA(); unsubAuthPWA = null }
  if (!qrChecked) {
    qrChecked = 1;
    const m = /[#&]davet=([a-f0-9]{16,64})/i.exec(location.hash);
    if (m) {
      qrInvite = m[1].toLowerCase(); mode = "reg";
      history.replaceState(null, "", location.pathname + location.search);
    }
  }
  const reg = mode === "reg";
  app.innerHTML =
    '<div class="auth-wrap">' +
    '<div class="auth-bg" aria-hidden="true"><div class="auth-orb o1"></div><div class="auth-orb o2"></div><div class="auth-orb o3"></div></div>' +
    '<div class="auth-card" id="af">' +
    '<div class="auth-sheen" aria-hidden="true"></div>' +
    '<div class="auth-hd"><h1>' + (reg ? "Kayıt ol" : "Giriş yap") + "</h1></div>" +
    '<p class="auth-sub">' + (reg ? "Yeni hesabını oluştur ve sohbete katıl" : "Kaldığın yerden devam etmek için giriş yap") + "</p>" +
    '<div class="auth-seg' + (reg ? " reg" : "") + '" role="tablist">' +
    '<i class="tind"></i>' +
    '<button type="button" id="swLogin" class="' + (!reg ? "on" : "") + '">Giriş yap</button>' +
    '<button type="button" id="swReg" class="' + (reg ? "on" : "") + '">Kayıt ol</button>' +
    "</div>" +
    '<div class="auth-fields">' +
    (reg ? '<label class="pick"><span id="rav"></span><span>Profil fotoğrafı ekle (isteğe bağlı)</span><input type="file" id="rf" accept="image/*" hidden></label>' : "") +
    '<input class="auth-in" type="text" id="un" placeholder="kullanıcı adı" maxlength="20" autocomplete="username" autocapitalize="off" autocorrect="off">' +
    '<input class="auth-in" type="password" id="pw" placeholder="şifre (en az 10 karakter)" autocomplete="' + (reg ? "new-password" : "current-password") + '">' +
    (reg ? '<input class="auth-in" type="text" id="iv" placeholder="davet kodu" autocomplete="off" autocapitalize="off" autocorrect="off">' : "") +
    "</div>" +
    '<p class="err" id="err"></p>' +
    '<button type="button" class="go" id="gob">' + (reg ? "Kayıt ol" : "Giriş yap") + "</button>" +
    '<button type="button" class="auth-inst" id="pwaAuthBtn" style="display:none">' + ico("download", 18) + "<span>Uygulama olarak yükle</span></button>" +
    "</div></div>";

  const card = $("#af");
  if (card) {
    card.addEventListener("pointermove", e => {
      const r = card.getBoundingClientRect();
      card.style.setProperty("--ax", e.clientX - r.left + "px");
      card.style.setProperty("--ay", e.clientY - r.top + "px");
    });
  }

  const pwaAuthBtn = $<HTMLButtonElement>("#pwaAuthBtn");
  if (pwaAuthBtn) {
    const syncAuthPWA = () => { pwaAuthBtn.style.display = isPWAInstallable() ? "flex" : "none" };
    syncAuthPWA();
    unsubAuthPWA = onPWAStateChange(syncAuthPWA);
    pwaAuthBtn.onclick = () => { triggerPWAInstall() };
  }

  $("#swLogin")!.onclick = () => { if (mode !== "login") { mode = "login"; showAuth() } };
  $("#swReg")!.onclick = () => { if (mode !== "reg") { mode = "reg"; showAuth() } };

  if (reg) {
    $("#rav")!.appendChild(av(null, "+"));
    $("#rf")!.onchange = e => {
      const f = (e.target as HTMLInputElement).files?.[0]; if (!f) return;
      pickedAvatar = f;
      const i = E("img", "av"); i.src = URL.createObjectURL(f);
      $("#rav")!.replaceChildren(i);
    };
  }
  if (reg && qrInvite) {
    const iv = $<HTMLInputElement>("#iv")!;
    const st = E("p", "mu", "Davet kontrol ediliyor…");
    iv.value = qrInvite; iv.style.display = "none"; iv.after(st);
    sb.rpc("qr_status", { t: qrInvite }).then(({ data }) => {
      const end = Date.now() + (Number(data) || 0) * 1000;
      const up = () => {
        if (!document.body.contains(st)) return;
        const k = Math.max(0, Math.round((end - Date.now()) / 1000));
        if (k) {
          st.textContent = "Davet linkiyle geldin ✓ Kalan süre: " + Math.floor(k / 60) + ":" + String(k % 60).padStart(2, "0");
          setTimeout(up, 1000);
        } else {
          st.textContent = "Bu davet süresi dolmuş ya da kullanılmış. Davet kodunu yaz ya da sahibinden yeni QR iste.";
          iv.style.display = ""; iv.value = ""; qrInvite = null;
        }
      };
      up();
    });
  }

  const submit = async () => {
    const btn = $<HTMLButtonElement>("#gob")!;
    if (btn.disabled) return;
    const u = $<HTMLInputElement>("#un")!.value.trim().toLowerCase();
    const p = $<HTMLInputElement>("#pw")!.value;
    const er = $("#err")!;
    if (!/^[a-z0-9_]{3,20}$/.test(u)) { er.textContent = "Kullanıcı adı 3-20 karakter olmalı; sadece harf (a-z), rakam ve alt çizgi."; return }
    if (p.length < 10) { er.textContent = "Şifre en az 10 karakter olmalı."; return }
    if (reg && !$<HTMLInputElement>("#iv")!.value.trim()) { er.textContent = "Davet kodunu yaz."; return }

    btn.disabled = true; er.textContent = "Bekle…";
    const email = u + "@" + MAIL;
    try {
      if (reg) {
        const ivVal = $<HTMLInputElement>("#iv")!.value.trim();
        const { data, error } = await sb.auth.signUp({ email, password: p, options: { data: { invite: ivVal } } });
        if (error) throw error;
        if (!data.session || !data.user) { er.textContent = "Supabase'de e-posta onayı hâlâ açık. Confirm email ayarını kapat."; btn.disabled = false; return }
        await ensureProfile(data.user.id, u);
        if (pickedAvatar) {
          try {
            me = data.user;
            const url = await upload(data.user.id, await shrink(pickedAvatar, 512, 0.8));
            await sb.from("profiles").update({ avatar_url: url }).eq("id", data.user.id);
            await loadProfs(); if (built) renderList();
          } catch { }
        }
      } else {
        const { error } = await sb.auth.signInWithPassword({ email, password: p });
        if (error) throw error;
      }
    } catch (x) { er.textContent = authMsg(x) }
    btn.disabled = false;
  };
  $("#gob")!.onclick = submit;
  $("#un")!.onkeydown = $("#pw")!.onkeydown = e => { if ((e as KeyboardEvent).key === "Enter") submit() };
}

async function ensureProfile(id: string, username: string): Promise<void> {
  try {
    const { error } = await sb.from("profiles").upsert({ id, username }, { onConflict: "id", ignoreDuplicates: true });
    if (error && /siniri/i.test(error.message)) { toast("Kullanıcı sınırı doldu (100)."); await sb.auth.signOut() }
  } catch { }
}

/* ---- VERİ YÜKLEME & SAYFALAMA ---- */
async function loadProfs(): Promise<void> {
  try {
    const { data, error } = await sb.from("profiles").select("*");
    if (error || !data) return;
    const np: Record<string, Profile> = {};
    (data as Profile[]).forEach(p => { np[p.id] = p });
    extra.forEach(id => { if (profs[id] && !np[id]) np[id] = profs[id] });
    profs = np;
    saveLocalCache();
  } catch { }
}

async function loadMsgs(): Promise<void> {
  try {
    const [r, pvRes] = await Promise.all([
      sb.from("messages").select("*").order("created_at", { ascending: false }).limit(150),
      sb.rpc("chat_previews").then(x => x, () => ({ data: null }))
    ]);
    if (r.error || !r.data) return;
    const pending = msgs.filter(m => m._pending);
    msgs = (r.data as ChatMessage[]).reverse();
    byId.clear();
    msgs.forEach(m => byId.set(m.id, m));
    ((pvRes.data as ChatMessage[] | null) || []).forEach(m => {
      if (!byId.has(m.id)) { byId.set(m.id, m); msgs.push(m) }
    });
    pending.forEach(pm => { byId.set(pm.id, pm); msgs.push(pm) });
    msgs.sort(byTime);
    saveLocalCache();
  } catch { }
}

async function older(): Promise<number> {
  const k = peer, uid = me?.id;
  if (!uid || !/^[\w:-]+$/.test(k)) return 0;
  const h = hist[k] || (hist[k] = {});
  if (h.busy || h.done) return 0;
  h.busy = 1;
  try {
    const first = msgs.find(m => !m._pending && chatKey(m) === k);
    let q = sb.from("messages").select("*").order("created_at", { ascending: false }).limit(40);
    if (first) q = q.lte("created_at", first.created_at);
    if (k === "all") q = q.is("receiver", null).is("group_id", null);
    else if (k.startsWith("g:")) q = q.eq("group_id", k.slice(2));
    else q = q.is("group_id", null).or("and(sender.eq." + uid + ",receiver.eq." + k + "),and(sender.eq." + k + ",receiver.eq." + uid + ")");
    const { data, error } = await q;
    if (!me || me.id !== uid || error) return 0;
    const fresh = ((data || []) as ChatMessage[]).filter(m => !byId.has(m.id) && !hid.has(m.id) && !blk.has(m.sender));
    if (!fresh.length) { h.done = 1; return 0 }
    fresh.forEach(m => { byId.set(m.id, m); msgs.push(m) });
    msgs.sort(byTime);
    loadRxFor(fresh.map(m => m.id));
    loadVotes(fresh.filter(m => m.kind === "poll").map(m => m.id));
    return fresh.length;
  } catch { return 0 } finally { h.busy = 0 }
}

const moreLeft = () => msgs.filter(inChat).length > shown || !(hist[peer]?.done);
async function loadMore(): Promise<void> {
  const box = $("#msgs") as (HTMLDivElement & { _more?: boolean }) | null;
  if (!box) return;
  if (msgs.filter(inChat).length > shown) { shown += 40; renderMsgs(true); return }
  const k = peer, n = await older();
  if (peer !== k) return;
  if (n) { shown += n; renderMsgs(true) } else box._more = moreLeft();
}
async function fill(): Promise<void> {
  const k = peer;
  for (let i = 0; i < 3 && peer === k && msgs.filter(inChat).length < 30; i++) {
    const had = msgs.filter(inChat).length, n = await older();
    if (peer !== k || !n) break;
    renderMsgs(had > 0);
  }
  const b = $("#msgs") as (HTMLDivElement & { _more?: boolean }) | null;
  if (b && peer === k) b._more = moreLeft();
}

/* ---- SEÇİM & SİLME ---- */
const cf = (q: any, k: string) =>
  k === "all"
    ? q.is("receiver", null).is("group_id", null)
    : k.startsWith("g:")
      ? q.eq("group_id", k.slice(2))
      : q.is("group_id", null).or("and(sender.eq." + me!.id + ",receiver.eq." + k + "),and(sender.eq." + k + ",receiver.eq." + me!.id + ")");

function rmFile(m: ChatMessage): void {
  if (okUrl(m.media_url)) {
    const p = decodeURIComponent(m.media_url.slice(m.media_url.indexOf("/media/") + 7));
    sb.storage.from("media").remove(hasT(m.media_url) ? [p, thumbOf(p)] : [p]);
  }
}
async function loadHid(): Promise<void> {
  try {
    const { data } = await sb.from("hidden_msgs").select("message_id").order("message_id", { ascending: false }).limit(1000);
    hid = new Set(((data || []) as Array<{ message_id: number }>).map(r => r.message_id));
  } catch { }
}
function dropHid(): void { msgs.filter(m => hid.has(m.id)).forEach(m => rmMsg(m.id, true)) }

const selTxt = (b: HTMLDivElement & { _t?: HTMLSpanElement }, n: number) => {
  const t = b._t; if (!t || Number(t.dataset.n) === n) return;
  t.dataset.n = String(n); t.textContent = n + " seçildi";
  t.classList.remove("bump"); void t.offsetWidth; t.classList.add("bump");
};

function selBar(
  on: { cancel: () => void; all: () => void; del: () => void; fwd?: () => void } | null,
  raised?: boolean
): (HTMLDivElement & { _t?: HTMLSpanElement }) | null {
  let b = $<HTMLDivElement & { _t?: HTMLSpanElement }>("#selbar");
  if (b) {
    if (!on) { b.id = ""; b.classList.add("out"); setTimeout(() => b!.remove(), 250); return null }
    b.remove();
  }
  if (!on) return null;
  b = E("div", "selbar") as HTMLDivElement & { _t?: HTMLSpanElement };
  b.id = "selbar";
  const c = E("button", "sbx", "İptal"), t = E("span", "sbt", "0 seçildi");
  const a = E("button", "sbx", "Tümü"), d = E("button", "sbx dng", "Sil");
  c.onclick = on.cancel; a.onclick = on.all; d.onclick = on.del;
  b.append(c, t, a);
  if (on.fwd) { const f = E("button", "sbx", "İlet"); f.onclick = on.fwd; b.append(f) }
  b.append(d); b._t = t; app.appendChild(b);
  if (raised) {
    const tb = $("#tabs");
    if (tb) b.style.bottom = Math.round(innerHeight - tb.getBoundingClientRect().top + 10) + "px";
  }
  return b;
}

function selUi(): void {
  const box = $("#msgs");
  if (box) box.querySelectorAll<HTMLElement>(".b").forEach(b => b.classList.toggle("sel", !!sel && sel.has(+b.dataset.id!)));
  const b = $<HTMLDivElement & { _t?: HTMLSpanElement }>("#selbar");
  if (b && sel) selTxt(b, sel.size);
}
function selStart(m: ChatMessage): void {
  sel = new Set([m.id]); selAll = false;
  $("#msgs")!.classList.add("selm"); $("#cmp")!.style.display = "none";
  selBar({
    cancel: selEnd,
    all: () => { msgs.filter(inChat).forEach(x => sel!.add(x.id)); selAll = true; selUi() },
    fwd: () => { const ms = [...sel!].map(i => byId.get(i)).filter((x): x is ChatMessage => !!x && !x._pending).sort(byTime); if (ms.length) fwdPick(ms, selEnd) },
    del: selDel
  });
  selUi();
}
function selTog(id: number): void {
  if (!sel) return;
  if (sel.has(id)) sel.delete(id); else sel.add(id);
  selAll = false;
  if (!sel.size) { selEnd(); return }
  selUi();
}
function selEnd(): void {
  sel = null; selAll = false; selBar(null);
  const b = $("#msgs"); if (b) { b.classList.remove("selm"); b.querySelectorAll(".sel").forEach(x => x.classList.remove("sel")) }
  const c = $("#cmp"); if (c) c.style.display = "";
}
function selDel(): void {
  if (!sel || !me) return;
  const ids = [...sel].filter(id => id > 0);
  const pends = [...sel].map(i => byId.get(i)).filter((m): m is ChatMessage => !!m && !!m._pending);
  const ok = ids.map(i => byId.get(i)).filter((m): m is ChatMessage => !!m && (m.sender === me!.id || (staff() && peer === "all")));
  const items: Array<{ t: string; d?: number; f?: () => void }> = [];
  if (ids.length || selAll) {
    items.push({ t: "Benden sil", d: 1, f: async () => { await (selAll ? wipe(peer, "me") : hideMsgs(ids)); selEnd() } });
  }
  if (ok.length) {
    items.push({ t: selAll ? "Herkesten sil" : "Herkesten sil (" + ok.length + ")", d: 1, f: async () => { await (selAll ? wipe(peer, "all") : delMany(ok)); selEnd() } });
  }
  if (pends.length) {
    items.push({
      t: "Bekleyenleri iptal et (" + pends.length + ")",
      d: 1,
      f: async () => {
        for (const pm of pends) {
          if (pm._localId) { await dequeueMessage(pm._localId); removePendingMsg(pm._localId) }
        }
        renderList(); selEnd();
      }
    });
  }
  sheet(sel.size + " mesaj silinsin mi?", items);
}
async function hideMsgs(ids: number[]): Promise<void> {
  if (!ids.length) return;
  const { error } = await sb.from("hidden_msgs").upsert(ids.map(id => ({ message_id: id })), { onConflict: "user_id,message_id", ignoreDuplicates: true });
  if (error) { toast("Silinemedi. SQL eklenmemiş olabilir."); return }
  ids.forEach(id => { hid.add(id); rmMsg(id, true) });
  renderList();
}
async function delMany(ms: ChatMessage[]): Promise<void> {
  const { data, error } = await sb.from("messages").delete().in("id", ms.map(m => m.id)).select();
  if (error) { toast("Mesajlar silinemedi"); return }
  ((data || []) as ChatMessage[]).forEach(r => { rmFile(r); rmMsg(r.id, true) });
  renderList();
}
async function wipe(k: string, wMode: "me" | "all"): Promise<void> {
  if (wMode === "me") {
    const { error } = await sb.rpc("hide_chat", { k });
    if (error) { toast("Silinemedi. SQL eklenmemiş olabilir."); return }
    await loadHid(); msgs.filter(m => !m._pending && chatKey(m) === k).forEach(m => rmMsg(m.id, true)); extra.delete(k);
  } else {
    let rows: ChatMessage[] | null = null;
    if (k !== "all" && !k.startsWith("g:") && canManage()) {
      const { data, error } = await sb.rpc("owner_wipe_dm", { peer_id: k });
      if (error) { toast("Silinemedi: " + error.message); return }
      rows = data as ChatMessage[];
    } else {
      const { data, error } = await cf(sb.from("messages").delete(), k).select();
      if (error) { toast("Silinemedi"); return }
      rows = data as ChatMessage[];
    }
    (rows || []).forEach(r => { rmFile(r); rmMsg(r.id, true) });
  }
  if (peer === k) renderMsgs();
  renderList();
}

function csStart(id: string): void {
  csel = new Set([id]);
  selBar({ cancel: csEnd, all: () => { rowMap.forEach((_r, k) => csel!.add(k)); csUi() }, del: csDel }, true);
  $("#list")!.classList.add("csm"); csUi();
}
function csUi(): void {
  rowMap.forEach((r, k) => r.classList.toggle("sel", !!csel && csel.has(k)));
  const b = $<HTMLDivElement & { _t?: HTMLSpanElement }>("#selbar");
  if (b && csel) selTxt(b, csel.size);
}
function csTog(id: string): void {
  if (!csel) return;
  if (csel.has(id)) csel.delete(id); else csel.add(id);
  if (!csel.size) { csEnd(); return }
  csUi();
}
function csEnd(): void { csel = null; selBar(null); const l = $("#list"); if (l) l.classList.remove("csm"); csUi() }
function csDel(): void {
  if (!csel) return;
  const ids = [...csel];
  const items: Array<{ t: string; d?: number; f?: () => void }> = [
    { t: "Benden sil", d: 1, f: async () => { for (const k of ids) await wipe(k, "me"); csEnd() } }
  ];
  if (canManage()) items.push({ t: "Herkesten sil", d: 1, f: async () => { for (const k of ids) await wipe(k, "all"); csEnd() } });
  sheet(ids.length + " sohbet silinsin mi?" + (canManage() ? "" : " Sohbet sadece sende silinir."), items);
}

/* ---- YANIT / TEPKİ / LİNK / SABİTLE / ARA / İLET ---- */
const firstEmoji = (v: string) => {
  try {
    const Seg = (Intl as unknown as { Segmenter: new () => { segment: (s: string) => Iterable<{ segment: string }> } }).Segmenter;
    return [...new Seg().segment(v)].map(x => x.segment).find(x => /\p{Extended_Pictographic}/u.test(x)) || "";
  } catch {
    return /\p{Extended_Pictographic}/u.test(v) ? [...v][0] : "";
  }
};

async function loadExtras(): Promise<void> {
  if (!me) return;
  try {
    const [a, b, c] = await Promise.all([
      sb.from("dm_reads").select("*").eq("peer", me.id),
      sb.from("reactions").select("*").order("created_at", { ascending: false }).limit(1000),
      sb.from("group_reads").select("*").limit(2000)
    ]);
    greads = {}; ((c.data || []) as Array<{ group_id: string; reader: string; last_id: number }>).forEach(r => (greads[r.group_id] || (greads[r.group_id] = {}))[r.reader] = r.last_id);
    reads = {}; ((a.data || []) as Array<{ reader: string; last_id: number }>).forEach(r => reads[r.reader] = r.last_id);
    rx = {}; ((b.data || []) as Array<{ message_id: number; user_id: string; emoji: string }>).forEach(r => (rx[r.message_id] || (rx[r.message_id] = {}))[r.user_id] = r.emoji);
  } catch { }
}
async function loadRxFor(ids: number[]): Promise<void> {
  if (!ids.length) return;
  try {
    const { data } = await sb.from("reactions").select("*").in("message_id", ids);
    ((data || []) as Array<{ message_id: number; user_id: string; emoji: string }>).forEach(r => setRx(r.message_id, r.user_id, r.emoji));
  } catch { }
}
function rxRow(id: number, hot?: string): HTMLDivElement | null {
  const r = rx[id]; if (!r) return null;
  const c: Record<string, number> = {};
  Object.values(r).forEach(e => c[e] = (c[e] || 0) + 1);
  const ks = Object.keys(c); if (!ks.length) return null;
  const w = E("div", "rx");
  ks.forEach(e => {
    const b = E("button", "rc" + (me && r[me.id] === e ? " on" : "") + (e === hot ? " pop" : ""), e + (c[e] > 1 ? " " + c[e] : ""));
    b.dataset.e = e; b.dataset.m = String(id); w.appendChild(b);
  });
  return w;
}
function setRx(id: number, uid: string, e: string | null, hot?: string): void {
  const r = rx[id] || (rx[id] = {});
  if (e) r[uid] = e; else delete r[uid];
  const b = $('#msgs [data-id="' + id + '"]'); if (!b) return;
  const old = b.querySelector(".rx"); if (old) old.remove();
  const n = rxRow(id, hot); if (n) b.insertBefore(n, b.querySelector("small"));
  b.classList.toggle("hr", !!n);
}
async function react(m: ChatMessage, e: string): Promise<void> {
  if (!me || m._pending) return;
  const cur = (rx[m.id] || {})[me.id];
  if (cur === e) {
    setRx(m.id, me.id, null);
    const { error } = await sb.from("reactions").delete().eq("message_id", m.id).eq("user_id", me.id);
    if (error) { setRx(m.id, me.id, cur); toast("Tepki kaldırılamadı") }
  } else {
    setRx(m.id, me.id, e, e);
    const { error } = await sb.from("reactions").upsert({ message_id: m.id, user_id: me.id, emoji: e }, { onConflict: "message_id,user_id" });
    if (error) { setRx(m.id, me.id, cur || null); toast("Tepki gönderilemedi") }
  }
}

function syncComposerButtons(val?: string): void {
  const has = !!(val ?? ($<HTMLTextAreaElement>("#tx")?.value || "")).trim();
  const sendEl = $("#send"), micEl = $("#mic");
  if (sendEl) sendEl.style.display = has ? "grid" : "none";
  if (micEl) micEl.style.display = has ? "none" : "grid";
}

function setReply(m: ChatMessage | null): void {
  if (editing) { editing = null; const t = $<HTMLTextAreaElement>("#tx"); if (t) { t.value = ""; syncComposerButtons("") } }
  replyTo = m; const r = $("#rpb"); if (!r) return;
  if (!m) {
    r.classList.add("out");
    setTimeout(() => { if (!replyTo) { r.style.display = "none"; r.classList.remove("out") } }, 240);
    return;
  }
  r.classList.remove("out");
  const d = E("div"), x = E("button", "ib"); x.innerHTML = ico("x", 18); x.onclick = () => setReply(null);
  d.append(E("b", "", who(m)), E("span", "", prev(m)));
  r.replaceChildren(d, x); r.style.display = "flex"; $<HTMLTextAreaElement>("#tx")!.focus();
}

function jump(id: number): void {
  const n = $('#msgs [data-id="' + id + '"]');
  if (!n) { toast("Mesaj yüklü değil"); return }
  n.scrollIntoView({ block: "center", behavior: "smooth" });
  n.classList.remove("fl"); void n.offsetWidth; n.classList.add("fl");
}

const URL_RE = /\b(?:https?:\/\/|www\.)[^\s<>"']+/gi;
const lpMem = new Map<string, Promise<LpData | null>>();
const lpWait: Array<() => Promise<void>> = [];
interface LpData { t: string; d: string; i: string; s: string }
let lpC: Record<string, LpData> = {}, lpBusy = 0;
try { lpC = JSON.parse(localStorage.getItem("lp1") || "{}") } catch { }

function trimUrl(u: string): string {
  u = u.replace(/[.,;:!?'"»”’\]}]+$/, "");
  while (u.endsWith(")") && (u.match(/\)/g) || []).length > (u.match(/\(/g) || []).length) u = u.slice(0, -1);
  return u;
}
function hrefOf(u: string): string | null {
  try { const x = new URL(/^www\./i.test(u) ? "https://" + u : u); return /^https?:$/.test(x.protocol) && x.hostname.includes(".") ? x.href : null } catch { return null }
}
function fillText(sp: HTMLElement, t: string): void {
  sp.replaceChildren(); let i = 0;
  for (const m of t.matchAll(URL_RE)) {
    const idx = m.index ?? 0;
    if (idx < i) continue;
    const u = trimUrl(m[0]), h = hrefOf(u); if (!h) continue;
    if (idx > i) sp.append(t.slice(i, idx));
    const a = E("a", "", u); a.href = h; a.target = "_blank"; a.rel = "noopener noreferrer nofollow";
    sp.appendChild(a); i = idx + u.length;
  }
  sp.append(t.slice(i));
}
function firstUrl(t: string): string | null {
  for (const m of t.matchAll(URL_RE)) { const h = hrefOf(trimUrl(m[0])); if (h) return h }
  return null;
}
function lpPump(): void {
  while (lpBusy < 3 && lpWait.length) { lpBusy++; lpWait.shift()!().finally(() => { lpBusy--; lpPump() }) }
}
function lpGet(h: string): Promise<LpData | null> {
  if (lpC[h]) return Promise.resolve(lpC[h]);
  if (lpMem.has(h)) return lpMem.get(h)!;
  const p = new Promise<LpData | null>(res =>
    lpWait.push(async () => {
      let r: LpData | null = null;
      try {
        const { data, error } = await sb.functions.invoke("link-preview", { body: { url: h } });
        if (!error && data && (data.title || data.image)) {
          r = { t: String(data.title || "").slice(0, 160), d: String(data.description || "").slice(0, 240), i: String(data.image || ""), s: String(data.site || "").slice(0, 60) };
        }
      } catch { }
      if (r) {
        lpC[h] = r;
        const ks = Object.keys(lpC); if (ks.length > 150) delete lpC[ks[0]];
        try { localStorage.setItem("lp1", JSON.stringify(lpC)) } catch { }
      }
      res(r);
    })
  );
  lpMem.set(h, p); lpPump(); return p;
}
function lpBuild(h: string, r: LpData): HTMLAnchorElement {
  const a = E("a", "lp"), t = E("div", "lpt");
  a.href = h; a.target = "_blank"; a.rel = "noopener noreferrer nofollow";
  if (/^https?:\/\//i.test(r.i)) {
    const i = E("img"); i.src = r.i; i.alt = ""; i.loading = "lazy"; i.decoding = "async";
    i.referrerPolicy = "no-referrer"; i.onerror = () => i.remove(); a.appendChild(i);
  }
  if (r.t) t.appendChild(E("b", "", r.t));
  if (r.d) t.appendChild(E("span", "", r.d));
  t.appendChild(E("div", "lpd", r.s || new URL(h).hostname.replace(/^www\./, "")));
  a.appendChild(t); return a;
}
function lpFor(b: HTMLElement, text: string): void {
  const h = firstUrl(text); if (!h) return;
  const put = (r: LpData) => {
    if (b.querySelector(":scope > .lp")) return;
    const a = lpBuild(h, r), sp = b.querySelector(":scope > span");
    if (sp) sp.after(a); else b.appendChild(a);
  };
  if (lpC[h]) { put(lpC[h]); return }
  lpGet(h).then(r => {
    if (!r || !b.isConnected) return;
    put(r);
    const box = $("#msgs") as (HTMLDivElement & { _stick?: boolean }) | null;
    if (box && box._stick) box.scrollTop = box.scrollHeight;
  });
}

const pm = (id: number) => byId.get(id) || pinMsg.get(id);
const meta = (m: ChatMessage) => (pins.has(m.id) ? "📌 " : "") + (m.edited_at ? "düzenlendi · " : "") + hm(m.created_at);
function upMeta(id: number): void {
  const b = $('#msgs [data-id="' + id + '"]'), s = b?.querySelector(":scope > small"), m = byId.get(id);
  if (s && m && !m._pending) s.textContent = meta(m);
}
const pinList = () =>
  [...pins.values()]
    .map(p => pm(p.message_id))
    .filter((m): m is ChatMessage => !!m && !hid.has(m.id) && inChat(m))
    .sort((a, b) => new Date(pins.get(b.id)!.created_at).getTime() - new Date(pins.get(a.id)!.created_at).getTime());

async function loadPinMsgs(): Promise<void> {
  const need = [...pins.keys()].filter(id => !byId.has(id) && !pinMsg.has(id)).slice(0, 100);
  if (!need.length) return;
  try {
    const { data } = await sb.from("messages").select("*").in("id", need);
    ((data || []) as ChatMessage[]).forEach(m => pinMsg.set(m.id, m));
    drawPin();
  } catch { }
}
async function loadPins(): Promise<void> {
  try {
    const { data } = await sb.from("pins").select("*").limit(1000);
    pins.clear();
    ((data || []) as Array<{ message_id: number; pinned_by?: string; created_at: string }>).forEach(r => pins.set(r.message_id, r));
    await loadPinMsgs(); drawPin();
  } catch { }
}
let drawPinKey = "";
function drawPin(): void {
  const ch = $("#chat"); if (!ch) return;
  let b = $("#pinb"); const l = pinList();
  if (drawPinKey !== peer) { drawPinKey = peer; pinI = 0 }
  if (!l.length) { if (b) b.remove(); ch.classList.remove("hp"); return }
  if (pinI >= l.length) pinI = 0;
  if (!b) {
    b = E("button", "pinb"); b.id = "pinb"; ch.appendChild(b);
    b.onclick = () => {
      const q = pinList(); if (!q.length) return;
      const i = pinI % q.length; goTo(q[i].id); pinI = (i + 1) % q.length; drawPin();
    };
  }
  const d = E("div");
  d.append(E("b", "", "📌 Sabitlenen mesaj" + (l.length > 1 ? " " + (pinI + 1) + "/" + l.length : "")), E("span", "", prev(l[pinI])));
  b.replaceChildren(d); ch.classList.add("hp");
}
async function togglePin(m: ChatMessage): Promise<void> {
  if (!me) return;
  const old = pins.get(m.id), ch = () => { drawPin(); upMeta(m.id) };
  if (old) {
    pins.delete(m.id); ch();
    const { error } = await sb.from("pins").delete().eq("message_id", m.id);
    if (error) { pins.set(m.id, old); ch(); toast("Sabitleme kaldırılamadı") } else toast("Sabitleme kaldırıldı");
  } else {
    pins.set(m.id, { message_id: m.id, pinned_by: me.id, created_at: new Date().toISOString() });
    pinI = 0; ch();
    const { error } = await sb.from("pins").upsert({ message_id: m.id, pinned_by: me.id }, { onConflict: "message_id", ignoreDuplicates: true });
    if (error) { pins.delete(m.id); ch(); toast("Sabitlenemedi. SQL çalıştırıldı mı?") } else toast("Mesaj sabitlendi");
  }
}

function setEdit(m: ChatMessage | null): void {
  const r = $("#rpb"), i = $<HTMLTextAreaElement>("#tx"); if (!r || !i) return;
  if (!m) {
    editing = null; r.classList.add("out");
    setTimeout(() => { if (!editing && !replyTo) { r.style.display = "none"; r.classList.remove("out") } }, 240);
    return;
  }
  replyTo = null; editing = m; r.classList.remove("out");
  const d = E("div"), x = E("button", "ib"); x.innerHTML = ico("x", 18);
  x.onclick = () => { setEdit(null); i.value = ""; syncComposerButtons("") };
  d.append(E("b", "", "Mesajı düzenle"), E("span", "", m.body || ""));
  r.replaceChildren(d, x); r.style.display = "flex";
  i.value = m.body || ""; $("#send")!.style.display = "grid"; $("#mic")!.style.display = "none"; i.focus();
}
async function saveEdit(m: ChatMessage, t: string): Promise<void> {
  if (!me) return;
  const { data, error } = await sb.from("messages").update({ body: t, edited_at: new Date().toISOString() }).eq("id", m.id).eq("sender", me.id).select();
  if (error || !data || !data.length) {
    toast("Mesaj düzenlenemedi. SQL çalıştırıldı mı?");
    setEdit(m); const i = $<HTMLTextAreaElement>("#tx"); if (i) i.value = t;
    return;
  }
  applyEdit(data[0] as ChatMessage);
}
function applyEdit(r: ChatMessage): void {
  const m = byId.get(r.id) || pinMsg.get(r.id);
  if (!m || (m.body === r.body && m.edited_at === r.edited_at)) return;
  [byId.get(r.id), pinMsg.get(r.id)].forEach(x => { if (x) { x.body = r.body; x.edited_at = r.edited_at } });
  const b = $('#msgs [data-id="' + r.id + '"]'), t = b?.querySelector<HTMLElement>(":scope > span");
  if (t && m.kind === "text") {
    fillText(t, r.body || "");
    const o = b!.querySelector(":scope > .lp"); if (o) o.remove();
    lpFor(b!, r.body || "");
  }
  upMeta(r.id);
  document.querySelectorAll('#msgs .qt[data-q="' + r.id + '"] span').forEach(x => { x.textContent = prev(m) });
  renderList(); drawPin();
}

async function goTo(id: number): Promise<void> {
  const k = peer; let n = 0;
  if (!byId.has(id)) toast("Mesaja gidiliyor…");
  while (!byId.has(id) && n++ < 30) { if (!(await older()) || peer !== k) break }
  if (peer !== k) return;
  const all = msgs.filter(inChat), i = all.findIndex(x => x.id === id);
  if (i < 0) { toast("Mesaj yüklenemedi"); return }
  if (all.length - i > shown) { shown = all.length - i + 10; renderMsgs(true) }
  jump(id);
}

function openSearch(): void {
  const s = mkSheet(), i = E("input", "fld"), out = E("div"), k = peer; let tm = 0, seq = 0;
  (s.parentNode as HTMLElement).classList.add("top"); s.classList.add("top");
  i.type = "search"; i.placeholder = "Bu sohbette ara"; i.autocomplete = "off"; i.enterKeyHint = "search"; i.style.marginTop = "0";
  s.append(i, out); i.focus({ preventScroll: true });
  const run = async () => {
    const q = i.value.trim(), n = ++seq; out.replaceChildren(); if (!q) return;
    const { data, error } = await cf(sb.from("messages").select("*").eq("kind", "text").ilike("body", "%" + q.replace(/[\\%_]/g, "\\$&") + "%"), k)
      .order("created_at", { ascending: false }).limit(40);
    if (n !== seq) return;
    if (error) { out.appendChild(E("p", "err", "Arama yapılamadı")); return }
    const rs = ((data || []) as ChatMessage[]).filter(m => !hid.has(m.id));
    if (!rs.length) { out.appendChild(E("p", "mu", "Sonuç bulunamadı")); return }
    rs.forEach(m => {
      const b = E("button", "shb srr"), sp = E("span"), body = m.body || "", j = body.toLowerCase().indexOf(q.toLowerCase());
      if (j < 0) sp.textContent = body;
      else { const st = Math.max(0, j - 24); sp.append((st ? "…" : "") + body.slice(st, j), E("mark", "", body.slice(j, j + q.length)), body.slice(j + q.length)) }
      b.append(E("b", "", who(m) + " · " + ago(m.created_at)), sp);
      b.onclick = () => { closeSheet(); goTo(m.id) }; out.appendChild(b);
    });
  };
  i.oninput = () => { clearTimeout(tm); tm = window.setTimeout(run, 300) };
  i.onkeydown = e => { if (e.key === "Enter") { clearTimeout(tm); run() } };
}

function fwdPick(ms: ChatMessage[], after?: () => void): void {
  const s = mkSheet(), keys = new Set(extra), list: Array<[string, string]> = [];
  msgs.forEach(m => keys.add(chatKey(m)));
  if (hasGC()) list.push(["all", "Genel sohbet"]);
  groups.forEach(g => list.push(["g:" + g.id, g.name]));
  keys.forEach(k => { const p = profs[k]; if (p) list.push([k, p.username + (k === me?.id ? " (Sen)" : "")]) });
  s.appendChild(E("div", "mu", "İlet: " + (ms.length > 1 ? ms.length + " mesaj" : "1 mesaj")));
  list.forEach(([k, n]) => {
    const b = E("button", "shb", n);
    b.onclick = () => { closeSheet(); if (after) after(); fwdTo(ms, k) };
    s.appendChild(b);
  });
  const c = E("button", "shb", "Vazgeç"); c.onclick = () => closeSheet(); s.appendChild(c);
}

async function fwdTo(ms: ChatMessage[], k: string): Promise<void> {
  if (!me) return;
  const get = (u: string) => fetch(u).then(r => { if (!r.ok) throw 0; return r.blob() });
  toast("İletiliyor…");
  try {
    for (const m of ms) {
      const row: Record<string, unknown> = { sender: me.id, ...tgt(k), kind: m.kind };
      if (m.kind === "text") row.body = m.body;
      else {
        if (!okUrl(m.media_url)) continue;
        const th = hasT(m.media_url) ? await get(thumbOf(m.media_url)).catch(() => null) : null;
        const tag = (/(-w\d+-[0-9a-z]{36})\.[a-z0-9]+$/i.exec(m.media_url.split("#")[0]) || [])[1] || "";
        row.media_url = await upload(me.id, await get(m.media_url), th, m.kind === "audio" ? tag : "");
      }
      const { data, error } = await sb.from("messages").insert(row).select().single();
      if (error) throw error;
      if (data) addMsg(data as ChatMessage);
    }
    toast("İletildi");
  } catch { toast("İletilemedi") }
}

/* ---- MESAJ BAĞLAM MENÜSÜ (KÖŞEDEN AÇILAN LİQUİD GLASS PENCERE) ---- */
function msgMenu(bubble: HTMLElement, m: ChatMessage, del: boolean): void {
  if (!me) return;
  if (m._pending) {
    const actions: ContextAction[] = [];
    if (navigator.onLine) {
      actions.push({ label: "Şimdi gönder", icon: "send", onClick: () => { flushOutbox() } });
    }
    actions.push({
      label: "Gönderimi iptal et",
      icon: "trash",
      danger: true,
      dividerBefore: actions.length > 0,
      onClick: async () => {
        if (m._localId) {
          await dequeueMessage(m._localId);
          removePendingMsg(m._localId);
          renderList();
        }
      }
    });
    openMsgContextMenu(bubble, { showReactions: false, onReact: () => { }, firstEmoji, actions });
    return;
  }

  const actions: ContextAction[] = [
    { label: "Yanıtla", icon: "reply", onClick: () => setReply(m) },
    { label: "İlet", icon: "fwd", onClick: () => fwdPick([m]) }
  ];
  if (m.kind === "text" && m.sender === me.id) {
    actions.push({ label: "Düzenle", icon: "edit", onClick: () => setEdit(m) });
  }
  if (peer !== "all" || staff()) {
    actions.push({ label: pins.has(m.id) ? "Sabitlemeyi kaldır" : "Sabitle", icon: "pin", onClick: () => togglePin(m) });
  }
  if (m.kind === "text" && navigator.clipboard) {
    actions.push({
      label: "Kopyala",
      icon: "copy",
      onClick: () => navigator.clipboard.writeText(m.body || "").then(() => toast("Kopyalandı")).catch(() => { })
    });
  }
  if (m.kind === "image" || m.kind === "sticker") {
    actions.push({ label: "Çıkartma olarak kaydet", icon: "sticker", onClick: () => stkSave(host, m.media_url) });
  }
  actions.push({ label: "Seç", icon: "sel", onClick: () => selStart(m) });
  if (del) {
    actions.push({
      label: "Mesajı sil",
      icon: "trash",
      danger: true,
      dividerBefore: true,
      onClick: () => delMsg(m)
    });
  }

  openMsgContextMenu(bubble, {
    currentReaction: (rx[m.id] || {})[me.id],
    showReactions: true,
    onReact: e => react(m, e),
    firstEmoji,
    actions
  });
}

/* ---- OKUNDU / ÇEVRİMİÇİ / YAZIYOR ---- */
function markRead(): void {
  if (!me || !built || document.hidden || !navigator.onLine) return;
  const k = peer, grp = isG() || k === "all", gid = k === "all" ? "all" : k.slice(2);
  let mx = 0;
  for (const m of msgs) if (!m._pending && m.sender !== me.id && inChat(m) && (grp || m.receiver === me.id) && m.id > mx) mx = m.id;
  if (!mx || (sentRead[k] || 0) >= mx) return;
  sentRead[k] = mx; myRead[k] = mx; renderList();
  const q = grp
    ? sb.from("group_reads").upsert({ group_id: gid, reader: me.id, last_id: mx }, { onConflict: "group_id,reader" })
    : sb.from("dm_reads").upsert({ reader: me.id, peer: k, last_id: mx }, { onConflict: "reader,peer" });
  q.then(r => { if (r.error) sentRead[k] = 0 });
}

function updSeen(): void {
  const box = $("#msgs") as (HTMLDivElement & { _seenFor?: number; _stick?: boolean }) | null;
  if (!box || !me) return;
  const old = box.querySelector(".seen"), grp = isG() || peer === "all";
  let last: ChatMessage | null = null;
  for (let i = msgs.length - 1; i >= 0; i--) {
    const m = msgs[i];
    if (m.sender === me.id && !m._pending && inChat(m)) { last = m; break }
  }
  let txt = "";
  if (last) {
    if (grp) {
      const r = greads[peer === "all" ? "all" : peer.slice(2)] || {};
      const n = Object.keys(r).filter(u => u !== me!.id && r[u] >= last!.id).length;
      if (n) txt = n + " kişi gördü";
    } else if ((reads[peer] || 0) >= last.id) txt = "Görüldü";
  }
  const b = txt && last ? box.querySelector('[data-id="' + last.id + '"]') : null;
  if (old && b && Number((old as HTMLElement).dataset.for) === last!.id) { if (old.textContent !== txt) old.textContent = txt; return }
  if (old) old.remove();
  if (!b || !last) { box._seenFor = 0; return }
  const s = E("div", "seen" + (box._seenFor === last.id ? " st" : ""), txt);
  s.dataset.for = String(last.id); box._seenFor = last.id; b.after(s);
  if (box._stick) box.scrollTop = box.scrollHeight;
}

function statusOf(): [string, string] {
  if (!navigator.onLine) return ["Çevrimdışı · Mesajlar sıraya alınır", "off"];
  if (peer === "all") return online.size ? [online.size + " kişi çevrimiçi", "on"] : ["", ""];
  if (isG()) return ["", ""];
  const u = profs[peer];
  if (!u || !me || u.id === me.id) return ["", ""];
  return actOf(u);
}

function subUi(): void {
  const s = $("#tsub"); if (!s) return;
  const names = Object.keys(typers).map(u => profs[u]?.username || "").filter(Boolean);
  if (names.length && navigator.onLine) {
    s.textContent = (peer === "all" || isG() ? names.slice(0, 2).join(", ") + (names.length > 2 ? " +" + (names.length - 2) : "") + " " : "") + "yazıyor…";
    s.className = "ty";
  } else {
    const [t, c] = statusOf(); s.textContent = t; s.className = c;
  }
  const box = $("#msgs") as (HTMLDivElement & { _stick?: boolean }) | null;
  if (!box) return;
  let tb = box.querySelector(".typb");
  if (names.length && navigator.onLine) {
    if (!tb) { tb = E("div", "typb"); tb.append(E("i"), E("i"), E("i")) }
    box.appendChild(tb);
    if (box._stick) box.scrollTop = box.scrollHeight;
  } else if (tb) tb.remove();
}

function typeSub(): void {
  if (typCh) { sb.removeChannel(typCh); typCh = null }
  typers = {};
  if (!me || !peer) return;
  typCh = sb
    .channel("ty:" + (peer === "all" ? "all" : isG() ? peer : [me.id, peer].sort().join("-")))
    .on("broadcast", { event: "typ" }, p => {
      const u = p.payload?.u as string | undefined;
      if (!u || !me || u === me.id) return;
      clearTimeout(typers[u]);
      typers[u] = window.setTimeout(() => { delete typers[u]; subUi() }, 4000);
      subUi();
    })
    .subscribe();
}
const typePing = () => {
  if (!typCh || !me || !navigator.onLine || Date.now() - lastTyp < 2500) return;
  lastTyp = Date.now();
  typCh.send({ type: "broadcast", event: "typ", payload: { u: me.id } }).catch(() => { });
};
function presenceSub(): void {
  if (!me) return;
  if (chan3) sb.removeChannel(chan3);
  chan3 = sb
    .channel("online", { config: { presence: { key: me.id } } })
    .on("presence", { event: "sync" }, () => { online = new Set(Object.keys(chan3!.presenceState())); subUi(); renderList() })
    .subscribe(st => { if (st === "SUBSCRIBED" && !document.hidden && navigator.onLine) chan3!.track({ at: Date.now() }) });
}
const touchSeen = () => {
  if (me && navigator.onLine) sb.from("profiles").update({ last_seen: new Date().toISOString() }).eq("id", me.id).then(() => { });
};

async function loadPrefs(): Promise<void> {
  if (!me) return;
  try {
    const [a, b, c] = await Promise.all([
      sb.from("dm_reads").select("*").eq("reader", me.id),
      sb.from("group_reads").select("*").eq("reader", me.id),
      sb.from("chat_prefs").select("*")
    ]);
    myRead = {};
    ((a.data || []) as Array<{ peer: string; last_id: number }>).forEach(r => myRead[r.peer] = r.last_id);
    ((b.data || []) as Array<{ group_id: string; last_id: number }>).forEach(r => myRead[r.group_id === "all" ? "all" : "g:" + r.group_id] = r.last_id);
    prefs = {};
    ((c.data || []) as Array<{ chat_key: string; muted?: boolean }>).forEach(r => prefs[r.chat_key] = r);
  } catch { }
}
function baseUnread(): void {
  try { ubase = JSON.parse(localStorage.getItem("ur1") || "null") } catch { ubase = null }
  if (!ubase) {
    ubase = {};
    msgs.forEach(m => { if (m._pending) return; const k = chatKey(m); if (m.id > (ubase![k] || 0)) ubase![k] = m.id });
    try { localStorage.setItem("ur1", JSON.stringify(ubase)) } catch { }
  }
}
function unreadMap(): Record<string, number> {
  const un: Record<string, number> = {};
  if (!me) return un;
  for (const m of msgs) {
    if (m._pending || m.sender === me.id) continue;
    const k = chatKey(m);
    if (m.id > Math.max(myRead[k] || 0, (ubase || {})[k] || 0)) un[k] = (un[k] || 0) + 1;
  }
  return un;
}
async function toggleMute(k: string): Promise<void> {
  const cur = !!prefs[k]?.muted;
  const { error } = await sb.from("chat_prefs").upsert({ chat_key: k, muted: !cur }, { onConflict: "user_id,chat_key" });
  if (error) { toast("Değiştirilemedi. SQL çalıştırıldı mı?"); return }
  prefs[k] = { chat_key: k, muted: !cur };
  toast(cur ? "Sesi açıldı" : "Sohbet sessize alındı"); renderList();
}
function chatMenu(): void {
  if (!me) return;
  const k = peer, mu = !!prefs[k]?.muted, dm = !isG() && k !== "all" && k !== me.id;
  sheet(
    null,
    [
      { t: "Mesajlarda ara", f: openSearch },
      { t: mu ? "Sesi aç" : "Sessize al", f: () => toggleMute(k) },
      { t: "Anket oluştur", f: pollNew }
    ].concat(dm ? [{ t: blk.has(k) ? "Engeli kaldır" : "Engelle", d: !blk.has(k), f: () => toggleBlock(k) }] as never : [])
  );
}

/* ---- ANKET / ENGEL ---- */
async function loadBlocks(): Promise<void> {
  if (!me) return;
  try {
    const { data } = await sb.from("blocks").select("blocked").eq("blocker", me.id);
    blk = new Set(((data || []) as Array<{ blocked: string }>).map(r => r.blocked));
  } catch { }
}
function dropBlk(): void { msgs.filter(m => blk.has(m.sender)).forEach(m => rmMsg(m.id, true)) }
async function toggleBlock(id: string): Promise<void> {
  if (!me) return;
  const on = blk.has(id);
  const { error } = on
    ? await sb.from("blocks").delete().eq("blocker", me.id).eq("blocked", id)
    : await sb.from("blocks").insert({ blocker: me.id, blocked: id });
  if (error) { toast("İşlem başarısız. Engelleme SQL'i çalıştırıldı mı?"); return }
  if (on) { blk.delete(id); hist = {}; await loadMsgs(); dropHid(); dropBlk(); renderMsgs(); toast("Engel kaldırıldı") }
  else { blk.add(id); dropBlk(); renderMsgs(); toast("Engellendi") }
  renderList();
}
async function loadVotes(ids: number[]): Promise<void> {
  const valid = ids.filter(id => id > 0 && byId.has(id));
  if (!valid.length) return;
  try {
    const { data } = await sb.from("poll_votes").select("*").in("message_id", valid);
    ((data || []) as Array<{ message_id: number; user_id: string; opt: number }>).forEach(r => (pv[r.message_id] || (pv[r.message_id] = {}))[r.user_id] = r.opt);
    valid.forEach(id => { const w = $('#msgs [data-p="' + id + '"]'), m = byId.get(id); if (w && m) pollDraw(w, m) });
  } catch { }
}
function setVote(id: number, uid: string, o: number | null): void {
  const v = pv[id] || (pv[id] = {});
  if (o == null) delete v[uid]; else v[uid] = o;
  const w = $('#msgs [data-p="' + id + '"]'), m = byId.get(id);
  if (w && m) pollDraw(w, m);
}
function pollDraw(w: HTMLElement, m: ChatMessage): void {
  let d: { q?: string; o?: string[] } | null = null;
  try { d = JSON.parse(m.body || "null") } catch { }
  if (!d || !Array.isArray(d.o)) { w.replaceChildren(E("span", "", "[anket açılamadı]")); return }
  const v = pv[m.id] || {}, vs = Object.values(v), tot = vs.length, my = me ? v[me.id] : undefined;
  const rows: HTMLElement[] = [E("b", "plq", d.q || "")];
  d.o.forEach((t, i) => {
    const n = vs.filter(x => x === i).length;
    const b = E("button", "plo" + (my === i ? " on" : "")), bar = E("i");
    bar.style.width = (tot ? Math.round((n / tot) * 100) : 0) + "%";
    b.append(bar, E("span", "", t), E("em", "", String(n)));
    b.onclick = () => vote(m, i);
    rows.push(b);
  });
  rows.push(E("div", "plt", tot + " oy")); w.replaceChildren(...rows);
}
function pollUI(m: ChatMessage): HTMLDivElement { const w = E("div", "pl"); w.dataset.p = String(m.id); pollDraw(w, m); return w }
async function vote(m: ChatMessage, i: number): Promise<void> {
  if (sel || !me || m._pending) return;
  const cur = (pv[m.id] || {})[me.id];
  if (cur === i) {
    setVote(m.id, me.id, null);
    const { error } = await sb.from("poll_votes").delete().eq("message_id", m.id).eq("user_id", me.id);
    if (error) { setVote(m.id, me.id, i); toast("Oy kaldırılamadı") }
  } else {
    setVote(m.id, me.id, i);
    const { error } = await sb.from("poll_votes").upsert({ message_id: m.id, user_id: me.id, opt: i }, { onConflict: "message_id,user_id" });
    if (error) { setVote(m.id, me.id, cur == null ? null : cur); toast("Oy verilemedi") }
  }
}
function pollNew(): void {
  const s = mkSheet(), q = E("input", "fld"), box = E("div"), mr = E("button", "shb", "＋ Seçenek ekle"), go = E("button", "shb", "Anketi gönder");
  const ins: HTMLInputElement[] = [];
  const addI = () => {
    const i = E("input", "fld"); i.placeholder = "Seçenek " + (ins.length + 1); i.maxLength = 60;
    ins.push(i); box.appendChild(i); if (ins.length >= 6) mr.style.display = "none";
  };
  s.appendChild(E("div", "mu", "Yeni anket")); q.placeholder = "Soru"; q.maxLength = 120; s.append(q, box, mr, go);
  addI(); addI(); mr.onclick = addI;
  go.onclick = async () => {
    const t = q.value.trim(), o = ins.map(i => i.value.trim()).filter(Boolean);
    if (!t || o.length < 2) { toast("Soru ve en az 2 seçenek yaz"); return }
    closeSheet();
    await sendPayload({ kind: "poll", body: JSON.stringify({ q: t, o }) });
  };
}

/* ---- GÖNDERME VE ÇEVRİMDIŞI KUYRUĞA EKLEME ---- */
async function sendPayload(payload: {
  kind: "text" | "image" | "video" | "audio" | "sticker" | "poll";
  body?: string;
  file?: Blob;
  thumb?: Blob | null;
  audioTag?: string;
  stickerUrl?: string;
}): Promise<void> {
  if (!me || !peer) return;
  const currentTarget = target();
  const currentReplyId = replyTo && !replyTo._pending ? replyTo.id : null;
  const currentChatKey = peer;

  const queueLocally = async (quietToast?: boolean) => {
    const q: QueuedMessage = {
      localId: "q-" + Date.now() + "-" + Math.random().toString(36).slice(2, 8),
      userId: me!.id,
      chatKey: currentChatKey,
      target: currentTarget,
      kind: payload.kind,
      body: payload.body,
      reply_to: currentReplyId,
      file: payload.file || null,
      fileName: (payload.file as File | undefined)?.name,
      fileType: payload.file?.type,
      thumb: payload.thumb || null,
      audioTag: payload.audioTag,
      stickerUrl: payload.stickerUrl,
      created_at: new Date().toISOString(),
      status: "queued"
    };
    await enqueueMessage(q);
    pendingLocalIds.add(q.localId);
    const pmObj = makePendingMsg(q);
    if (replyTo) setReply(null);
    addMsg(pmObj);
    renderList();
    updOfflineBar();
    if (!quietToast) toast("Çevrimdışı — bağlantı gelince iletilecek");
  };

  if (!navigator.onLine) {
    await queueLocally();
    return;
  }

  try {
    let mediaUrl: string | undefined;
    if (payload.file) {
      toast("Gönderiliyor…");
      mediaUrl = await upload(me.id, payload.file, payload.thumb || null, payload.audioTag || "");
    } else if (payload.kind === "sticker" && payload.stickerUrl) {
      toast("Gönderiliyor…");
      const b = await fetch(payload.stickerUrl).then(r => { if (!r.ok) throw new TypeError("Fetch failed"); return r.blob() });
      mediaUrl = await upload(me.id, b);
    }

    const row: Record<string, unknown> = {
      sender: me.id,
      ...currentTarget,
      kind: payload.kind,
      ...(payload.body != null ? { body: payload.body } : {}),
      ...(mediaUrl ? { media_url: mediaUrl } : {}),
      ...(currentReplyId ? { reply_to: currentReplyId } : {})
    };
    const { data, error } = await sb.from("messages").insert(row).select().single();
    if (error) throw error;
    if (replyTo) setReply(null);
    if (data) addMsg(data as ChatMessage);
  } catch (err) {
    if (isOfflineErr(err)) {
      await queueLocally();
    } else {
      toast("Mesaj gönderilemedi");
      throw err;
    }
  }
}

async function sendText(): Promise<void> {
  const i = $<HTMLTextAreaElement>("#tx"); if (!i) return;
  const t = i.value.trim(); if (!t) return;
  if (editing) {
    const m = editing; i.value = ""; syncComposerButtons(""); setEdit(null);
    if (t !== m.body) await saveEdit(m, t.slice(0, 2000));
    return;
  }
  i.value = ""; syncComposerButtons("");
  try {
    await sendPayload({ kind: "text", body: t.slice(0, 2000) });
  } catch {
    i.value = t; syncComposerButtons(t);
  }
}

async function handleMediaFile(f: File, expectedKind?: "image" | "video"): Promise<void> {
  const kind = f.type.startsWith("video") ? "video" : f.type.startsWith("image") ? "image" : null;
  if (!kind || (expectedKind && kind !== expectedKind)) {
    toast(expectedKind === "video" ? "Lütfen bir video seç" : expectedKind === "image" ? "Lütfen bir fotoğraf seç" : "Sadece fotoğraf ve video gönderilebilir");
    return;
  }
  if (f.size > 50 * 1024 * 1024) { toast("Dosya 50 MB sınırını aşıyor"); return }
  try {
    let full: File | Blob = f, th: Blob | null = null;
    if (kind === "image") {
      full = await shrink(f, 1280, 0.8);
      if (full !== f && f.type !== "image/gif") {
        const t = await shrink(full, 360, 0.7);
        if (t !== full) th = t;
      }
    } else {
      th = await vthumb(f);
    }
    await sendPayload({ kind, file: full, thumb: th });
  } catch {
    toast("Dosya gönderilemedi");
  }
}

/* ---- SEKMELER, LİSTE & BALONLAR ---- */
function tab(i: number): void {
  const t = $("#tabs"); if (!t) return;
  t.classList.toggle("p", i === 1);
  t.querySelectorAll("button").forEach((b, k) => b.classList.toggle("on", k === i));
  $("#pgc")!.classList.toggle("on", i === 0);
  $("#pgp")!.classList.toggle("on", i === 1);
  if (i === 1) drawProfile(host);
  else document.querySelectorAll<HTMLVideoElement>("#pgp video").forEach(v => v.pause());
  const sb2 = $("#selbar");
  if (sb2 && csel) sb2.classList.toggle("away", i !== 0);
}

function tabDrag(): void {
  const tb = $("#tabs"), pill = tb?.querySelector(".tind");
  if (!tb || !pill) return;
  let st: { x0: number; id: number; drag: number; px: number; w: number } | null = null;
  const pad = 5;
  const geo = () => { const r = tb.getBoundingClientRect(); return { r, w: (r.width - pad * 2) / 2 } };
  const glow = (e: PointerEvent, r: DOMRect) => {
    tb.style.setProperty("--gx", e.clientX - r.left + "px");
    tb.style.setProperty("--gy", e.clientY - r.top + "px");
  };
  const done = (commit: boolean) => {
    if (!st) return;
    const { drag, px, w } = st; st = null;
    tb.classList.remove("press", "drag");
    if (drag) {
      tb.style.removeProperty("--tx");
      if (commit) tab(px > w / 2 ? 1 : 0);
      else tab(tb.classList.contains("p") ? 1 : 0);
    }
  };
  tb.addEventListener("pointerdown", e => {
    const g = geo();
    st = { x0: e.clientX, id: e.pointerId, drag: 0, px: tb.classList.contains("p") ? g.w : 0, w: g.w };
    tb.classList.remove("mini"); tb.classList.add("press"); glow(e, g.r);
  });
  tb.addEventListener("pointermove", e => {
    if (!st) return;
    const g = geo(); glow(e, g.r);
    if (!st.drag && Math.abs(e.clientX - st.x0) > 6) {
      st.drag = 1; try { tb.setPointerCapture(st.id) } catch { }
      tb.classList.add("drag");
    }
    if (!st.drag) return;
    st.w = g.w; st.px = Math.max(0, Math.min(g.w, e.clientX - g.r.left - pad - g.w / 2));
    tb.style.setProperty("--tx", st.px + "px");
    const i = st.px > g.w / 2 ? 1 : 0;
    tb.querySelectorAll("button").forEach((b, k) => b.classList.toggle("on", k === i));
  });
  tb.addEventListener("pointerup", () => done(true));
  tb.addEventListener("pointercancel", () => done(false));
}

function glassInit(): void {
  const ch = $("#chat"), hd = ch?.querySelector<HTMLElement>(".hd"), rp = $("#rpb"), cp = $("#cmp"), tb = $("#tabs"), ls = $("#lst");
  if (!ch || !hd || !rp || !cp) return;
  const dk = E("div", "dock"); rp.before(dk); dk.append(rp, cp); tabDrag();
  const l2 = $("#list");
  if (l2 && tb) {
    let ly = 0;
    l2.addEventListener("scroll", () => {
      const y = l2.scrollTop, d = y - ly;
      if (Math.abs(d) < 8) return;
      tb.classList.toggle("mini", d > 0 && y > 60); ly = y;
    }, { passive: true });
  }
  if (window.ResizeObserver) {
    new ResizeObserver(() => { ch.style.setProperty("--hh", hd.offsetHeight + "px"); ch.style.setProperty("--dh", dk.offsetHeight + "px") }).observe(dk);
    new ResizeObserver(() => ch.style.setProperty("--hh", hd.offsetHeight + "px")).observe(hd);
    if (tb && ls) new ResizeObserver(() => ls.style.setProperty("--tbh", tb.offsetHeight + "px")).observe(tb);
  }
}

function buildUI(): void {
  built = true; rowMap.clear(); drawListDone = 0;
  if (unsubAuthPWA) { unsubAuthPWA(); unsubAuthPWA = null }
  if (unsubHeaderPWA) { unsubHeaderPWA(); unsubHeaderPWA = null }
  app.innerHTML =
    '<section class="pn" id="lst"><div class="tabpgs"><div class="tpg on" id="pgc"><div class="hd"><h1>Sohbetler</h1><span class="hd-act" id="hdAct"><button class="ib" id="plus" aria-label="Yeni sohbet">' + ico("plus") + '</button></span></div><div class="list" id="list"></div></div>' +
    '<div class="tpg" id="pgp"><div class="hd"><h1>Profil</h1><button class="ib" id="gear" aria-label="Ayarlar">' + ico("set") + '</button></div><div class="list" id="pbody"></div></div></div>' +
    '<nav class="tabs" id="tabs"><i class="tind"></i><button class="on" aria-label="Sohbet">' + ico("chat", 24) + '<span>Sohbet</span></button><button aria-label="Profil">' + ico("user", 24) + '<span>Profil</span></button></nav></section>' +
    '<section class="pn" id="chat"><div class="hd"><button class="ib bk" id="back" aria-label="Geri">' + ico("back", 26) + '</button><span id="tav"></span><div class="tt"><b id="tname"></b><small id="tsub"></small></div><button class="ib" id="more" aria-label="Menü">' + ico("more") + '</button></div><div class="msgs" id="msgs"></div>' +
    '<div class="rpb" id="rpb" style="display:none"></div><div class="comp" id="cmp"><button type="button" class="ib" id="attachBtn" aria-label="Fotoğraf veya video ekle">' + ico("img") + '</button><input type="file" id="afImg" accept="image/*" hidden><input type="file" id="afVid" accept="video/*" hidden><button class="ib" id="stkb" aria-label="Çıkartma">' + ico("sticker") + '</button><textarea id="tx" rows="1" wrap="off" placeholder="Mesaj" autocomplete="off" autocorrect="off" enterkeyhint="send" data-lpignore="true" data-1p-ignore="true" data-form-type="other"></textarea><button class="ib" id="mic" aria-label="Sesli mesaj">' + ico("mic") + '</button><button class="ib go" id="send" aria-label="Gönder" style="display:none">' + ico("send") + "</button></div>" +
    '<div class="comp" id="rb" style="display:none"><button class="ib" id="rx" aria-label="İptal">' + ico("x") + '</button><div class="rwv"><i class="rdot"></i><span class="rt" id="rtm">0:00</span><canvas id="rcv"></canvas></div><button class="ib go" id="rs" aria-label="Gönder">' + ico("send") + "</button></div></section>";

  const hdAct = $("#hdAct");
  if (hdAct) {
    const instBtn = createInstallIconBtn();
    hdAct.prepend(instBtn);
    unsubHeaderPWA = onPWAStateChange(() => {
      instBtn.style.display = isPWAInstallable() ? "grid" : "none";
    });
  }

  $("#back")!.onclick = closeChat;
  $("#more")!.onclick = chatMenu;
  $("#tabs")!.querySelectorAll("button").forEach((b, i) => b.onclick = () => tab(i));
  $("#plus")!.onclick = newChat;
  $("#gear")!.onclick = () => fillSettings(host, mkSheet(), true, {
    openProfile: () => showProfile(host, profs[me!.id], profileActions),
    openGC,
    openRoles,
    openAdmin
  });
  glassInit();

  $("#send")!.onclick = sendText;
  $("#mic")!.onclick = () => startRec(host);
  $("#stkb")!.onclick = () => stkOpen(host);
  $("#rx")!.onclick = () => stopRec(true);
  $("#rs")!.onclick = () => stopRec(false);

  const tx = $<HTMLTextAreaElement>("#tx")!;
  tx.oninput = e => {
    const t = !!(e.target as HTMLTextAreaElement).value.trim();
    $("#send")!.style.display = t ? "grid" : "none";
    $("#mic")!.style.display = t ? "none" : "grid";
    if (t) typePing();
  };
  tx.onkeydown = e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendText() } };

  const attachBtn = $("#attachBtn")!;
  const afImg = $<HTMLInputElement>("#afImg")!;
  const afVid = $<HTMLInputElement>("#afVid")!;
  attachBtn.onclick = () => {
    openAttachPopover(attachBtn, {
      onPhoto: () => afImg.click(),
      onVideo: () => afVid.click(),
      onPoll: () => pollNew()
    });
  };
  afImg.onchange = async e => {
    const f = (e.target as HTMLInputElement).files?.[0]; (e.target as HTMLInputElement).value = "";
    if (f) await handleMediaFile(f, "image");
  };
  afVid.onchange = async e => {
    const f = (e.target as HTMLInputElement).files?.[0]; (e.target as HTMLInputElement).value = "";
    if (f) await handleMediaFile(f, "video");
  };

  const mb = $("#msgs") as HTMLDivElement & { _stick?: boolean; _more?: boolean; _ld?: number };
  let pt = 0, px = 0, py = 0; mb._stick = true;
  const pc = () => clearTimeout(pt);
  const can = (b: HTMLElement | null) => b && (b.classList.contains("me") || (staff() && peer === "all"));
  const press = (b: HTMLElement) => {
    if (sel) return;
    const m = byId.get(+b.dataset.id!);
    if (m) msgMenu(b, m, !!can(b));
  };
  mb.addEventListener("pointerdown", e => {
    const b = (e.target as HTMLElement).closest<HTMLElement>(".b"); if (!b) return;
    px = e.clientX; py = e.clientY; pt = window.setTimeout(() => press(b), 450);
  });
  mb.addEventListener("pointerup", pc); mb.addEventListener("pointercancel", pc);
  mb.addEventListener("pointermove", e => { if (Math.abs(e.clientX - px) + Math.abs(e.clientY - py) > 10) pc() });
  mb.addEventListener("contextmenu", e => { const b = (e.target as HTMLElement).closest<HTMLElement>(".b"); if (b) { e.preventDefault(); pc(); press(b) } });
  mb.addEventListener("click", e => {
    const t = e.target as HTMLElement;
    if (sel) { const bb = t.closest<HTMLElement>(".b"); if (bb) { e.preventDefault(); selTog(+bb.dataset.id!) } return }
    const pendBubble = t.closest<HTMLElement>(".b.pending");
    if (pendBubble && !t.closest("button,video,audio")) {
      const m = byId.get(+pendBubble.dataset.id!);
      if (m) { msgMenu(pendBubble, m, true); return }
    }
    if (t.tagName === "IMG" && t.dataset.full) viewImg(t.dataset.full);
    const rc = t.closest<HTMLElement>(".rc"), qt = t.closest<HTMLElement>(".qt");
    if (rc) { const m = byId.get(+rc.dataset.m!); if (m) react(m, rc.dataset.e!) }
    else if (qt) jump(+qt.dataset.q!);
  });

  let sw: { b: HTMLElement; x: number; y: number; dir: number; on: number; go: number } | null = null;
  mb.addEventListener("touchstart", e => {
    const b = (e.target as HTMLElement).closest<HTMLElement>(".b");
    sw = b && !sel ? { b, x: e.touches[0].clientX, y: e.touches[0].clientY, dir: b.classList.contains("me") ? -1 : 1, on: 0, go: 0 } : null;
  }, { passive: true });
  mb.addEventListener("touchmove", e => {
    if (!sw) return;
    const dx = (e.touches[0].clientX - sw.x) * sw.dir, dy = e.touches[0].clientY - sw.y;
    if (!sw.on) { if (Math.abs(dy) > 12 || dx < -8) { sw = null; return } if (dx < 10) return; sw.on = 1; sw.b.classList.add("rsw"); sw.b.style.transition = "none" }
    const x = Math.max(0, dx), p = Math.min(1, x / 64);
    sw.b.style.transform = "translateX(" + sw.dir * 86 * (1 - Math.exp(-x / 80)) + "px)";
    sw.b.style.setProperty("--p", String(p));
    if (p >= 1 && !sw.go) { sw.go = 1; sw.b.classList.add("rgo"); if (navigator.vibrate) navigator.vibrate(12) }
    else if (p < 1 && sw.go) { sw.go = 0; sw.b.classList.remove("rgo") }
  }, { passive: true });
  const swEnd = () => {
    if (!sw) return;
    const { b, go, on } = sw; sw = null; if (!on) return;
    b.style.transition = "transform .5s cubic-bezier(.34,1.56,.64,1)"; b.style.transform = "";
    setTimeout(() => { b.style.transition = ""; b.classList.remove("rsw", "rgo"); b.style.removeProperty("--p") }, 500);
    if (go) { const m = byId.get(+b.dataset.id!); if (m && !m._pending) setReply(m) }
  };
  mb.addEventListener("touchend", swEnd, { passive: true }); mb.addEventListener("touchcancel", swEnd, { passive: true });
  mb.addEventListener("load", e => { if (mb._stick && (e.target as HTMLElement).tagName === "IMG") mb.scrollTop = mb.scrollHeight }, true);
  mb.addEventListener("scroll", () => {
    mb._stick = mb.scrollHeight - mb.scrollTop - mb.clientHeight < 160;
    if (mb.scrollTop < 80 && mb._more && !mb._ld) { mb._ld = 1; loadMore().catch(() => { }).then(() => setTimeout(() => mb._ld = 0, 250)) }
  }, { passive: true });

  renderList(); renderTop(); renderMsgs(); updOfflineBar();
}

async function gcGate(): Promise<void> {
  await loadProfs();
  if (hasGC()) openChat("all"); else toast("Genel sohbet kapalı");
}
function openChat(id: string): void {
  if (id === "all" && !hasGC()) { gcGate(); return }
  peer = id; shown = 50; app.classList.add("open"); history.pushState({ c: 1 }, "");
  renderList(); renderTop(); setReply(null); renderMsgs(); markRead();
  fill().catch(() => { }); typeSub(); subUi(); updOfflineBar();
  if (!isG() && peer !== "all" && me && peer !== me.id && navigator.onLine) {
    sb.from("profiles").select("last_seen").eq("id", peer).single().then(({ data }) => {
      if (data && profs[peer]) { profs[peer].last_seen = data.last_seen; subUi() }
    });
  }
}
function closeChat(): void { if (app.classList.contains("open")) history.back() }

function renderList(): void {
  if (!rlq) rlq = requestAnimationFrame(() => { rlq = 0; drawList() });
}
function mkRow() {
  const r = E("button", "row") as HTMLButtonElement & { _id?: string; _nb?: HTMLElement; _pre?: HTMLElement; _tm?: HTMLElement; _bd?: HTMLElement; _ns?: string; _bk?: string; _as?: string; _lp?: number };
  const d = E("div"), nb = E("b"), pre = E("span", "mu"), tm = E("span", "mu tm"), bd = E("span", "bd");
  bd.style.display = "none"; d.append(nb, pre); r.append(E("div", "av"), d, tm, bd);
  r._nb = nb; r._pre = pre; r._tm = tm; r._bd = bd;
  r.onclick = () => { if (r._lp) { r._lp = 0; return } csel ? csTog(r._id!) : openChat(r._id!) };
  let t = 0;
  r.addEventListener("pointerdown", () => {
    r._lp = 0; clearTimeout(t);
    t = window.setTimeout(() => { r._lp = 1; if (navigator.vibrate) navigator.vibrate(10); csel ? csTog(r._id!) : csStart(r._id!) }, 480);
  });
  (["pointerup", "pointerleave", "pointercancel"] as const).forEach(ev => r.addEventListener(ev, () => clearTimeout(t)));
  r.addEventListener("contextmenu", e => e.preventDefault());
  return r;
}
function mkPH(): HTMLButtonElement {
  const r = E("button", "row in"), d = E("div");
  d.append(E("b", "", "Yeni sohbet"), E("span", "mu", "Kullanıcı adı yazarak birini ekle"));
  r.append(gav("+"), d, E("span", "mu tm")); r.onclick = () => newChat();
  return r;
}
function drawList(): void {
  const l = $("#list"); if (!l || !me) return;
  const last: Record<string, ChatMessage> = {}, keys = new Set(extra);
  for (const m of msgs) { const k = chatKey(m); last[k] = m; keys.add(k) }
  const items: Array<{ id: string; name: string; g?: number; url?: string | null; u?: Profile; m?: ChatMessage }> =
    (hasGC() ? [{ id: "all", name: "Genel sohbet", g: 1 }] : []).concat(groups.map(g => ({ id: "g:" + g.id, name: g.name, g: 1, url: g.avatar_url })));
  keys.forEach(k => { const p = profs[k]; if (p) items.push({ id: k, name: k === me!.id ? p.username + " (Sen)" : p.username, u: p }) });
  items.forEach(i => i.m = last[i.id]);
  const un = unreadMap(); let tot = 0;
  const ph = phCache || (phCache = mkPH()), plus = $("#plus");
  if (items.length) { ph.remove(); if (plus) plus.style.display = "" }
  items.sort((a, b) => Number(b.id === "all") - Number(a.id === "all") || (b.m ? +new Date(b.m.created_at) : 0) - (a.m ? +new Date(a.m.created_at) : 0) || a.name.localeCompare(b.name));
  const first = !drawListDone; drawListDone = 1; const today = new Date().toDateString(), seen = new Set<string>();
  items.forEach((i, n) => {
    let r = rowMap.get(i.id);
    if (!r) { r = mkRow(); r._id = i.id; rowMap.set(i.id, r); if (first) { r.classList.add("in"); r.style.animationDelay = Math.min(n, 10) * 40 + "ms" } }
    const m = i.m;
    const pre = m ? (m._pending ? "Bekliyor: " : m.sender === me!.id ? "Sen: " : "") + prev(m) : "Henüz mesaj yok";
    const dt = m ? new Date(m.created_at) : null, tm = dt ? (dt.toDateString() === today ? hm(dt) : DF.format(dt)) : "";
    const mu = !!prefs[i.id]?.muted, ns = i.name + "|" + (i.u?.role || "") + "|" + mu;
    if (r._ns !== ns) {
      r._ns = ns; r._nb!.textContent = i.name;
      if (i.u) { const g = badge(i.u); if (g) r._nb!.appendChild(g) }
      if (mu) r._nb!.appendChild(E("span", "mi", " 🔕"));
    }
    if (r._pre!.textContent !== pre) r._pre!.textContent = pre;
    if (r._tm!.textContent !== tm) r._tm!.textContent = tm;
    const nu = un[i.id] || 0; if (nu && !mu) tot += nu;
    const bs = nu > 99 ? "99+" : nu ? String(nu) : "", bk = bs + "|" + mu;
    if (r._bk !== bk) { r._bk = bk; r._bd!.textContent = bs; r._bd!.style.display = nu ? "" : "none"; r._bd!.classList.toggle("mut", mu) }
    const as = i.id + "|" + (i.url || i.u?.avatar_url || "") + "|" + i.name.charAt(0);
    if (r._as !== as) { r._as = as; r.replaceChild(i.id === "all" ? gav("#") : i.g ? gav(i.name, i.url) : av(i.u), r.firstChild!) }
    seen.add(i.id);
    if (l.children[n] !== r) l.insertBefore(r, l.children[n] || null);
  });
  rowMap.forEach((r, k) => { if (!seen.has(k)) { collapse(r); rowMap.delete(k) } });
  document.title = (tot ? "(" + tot + ") " : "") + "•";
  if (!items.length) { l.appendChild(ph); if (plus) plus.style.display = "none" }
}

const profileActions = {
  isBlocked: (id: string) => blk.has(id),
  toggleBlock,
  adm
};

function renderTop(): void {
  const all = peer === "all", g = isG() ? groups.find(x => "g:" + x.id === peer) : null, u = profs[peer], t = $("#tname");
  if (!t || !me) return;
  $("#tav")!.replaceChildren(all ? gav("#") : g ? gav(g.name, g.avatar_url) : av(u));
  t.replaceChildren(document.createTextNode(all ? "Genel sohbet" : g ? g.name : u ? u.username + (u.id === me.id ? " (Sen)" : "") : ""));
  if (u && !g) { const b = badge(u); if (b) t.appendChild(b) }
  $("#tav")!.onclick = t.onclick = () => (g ? groupInfo(host, g) : u && showProfile(host, u, profileActions));
}

function node(m: ChatMessage): HTMLDivElement {
  const mine = m.sender === me?.id, same = lastSender === m.sender;
  const b = E("div", "b" + (mine ? " me" : "") + (same ? " g" : "") + (m._pending ? " pending" : ""));
  b.dataset.id = String(m.id);
  if (!mine && (isG() || peer === "all") && !same) b.appendChild(E("div", "nm", profs[m.sender]?.username || "Bilinmeyen"));
  if (m.reply_to) {
    const q = byId.get(m.reply_to), qt = E("div", "qt"); qt.dataset.q = String(m.reply_to);
    qt.append(E("b", "", q ? who(q) : "Mesaj"), E("span", "", q ? prev(q) : "Eski mesaj")); b.appendChild(qt);
  }
  const mediaSrc = m._localUrl || m.media_url;
  const thumbSrc = m._localThumbUrl || (m.media_url && hasT(m.media_url) ? thumbOf(m.media_url) : null);

  if (m.kind === "text") { const sp = E("span"); fillText(sp, m.body || ""); b.appendChild(sp); lpFor(b, m.body || "") }
  else if (m.kind === "poll") b.appendChild(pollUI(m));
  else if (!m._pending && !okUrl(m.media_url)) b.appendChild(E("span", "", "[medya açılamadı]"));
  else if (m.kind === "image" && mediaSrc) {
    const i = E("img"); i.src = thumbSrc || mediaSrc; i.dataset.full = mediaSrc; i.alt = "Fotoğraf"; i.loading = "lazy"; i.decoding = "async";
    if (thumbSrc && !m._pending) i.onerror = () => { i.onerror = null; i.src = mediaSrc };
    b.appendChild(i);
  } else if (m.kind === "video" && mediaSrc) {
    const v = E("video"); v.src = mediaSrc; v.controls = true; v.playsInline = true; v.preload = thumbSrc ? "none" : "metadata";
    if (thumbSrc) v.poster = thumbSrc;
    b.appendChild(v);
  } else if (m.kind === "audio" && mediaSrc) {
    b.appendChild(voiceUI(mediaSrc));
  } else if (m.kind === "sticker" && mediaSrc) {
    const i = E("img"); i.src = mediaSrc; i.dataset.full = mediaSrc; i.alt = "Çıkartma"; i.loading = "lazy"; i.decoding = "async";
    b.classList.add("stk"); b.appendChild(i);
  }

  const rr = rxRow(m.id);
  if (rr) { b.appendChild(rr); b.classList.add("hr") }

  const sm = E("small");
  if (m._pending) {
    const st = E("span", "pend-st");
    st.innerHTML = '<span class="pend-ic' + (m._sending ? " pend-spin" : "") + '">' + ico("clock", 12) + "</span>" + (m._sending ? "Gönderiliyor" : "Bekliyor");
    sm.append(st, document.createTextNode(" · " + hm(m.created_at)));
  } else {
    sm.textContent = meta(m);
  }
  b.appendChild(sm);
  lastSender = m.sender;
  return b;
}

function renderMsgs(keep?: boolean): void {
  const box = $("#msgs") as (HTMLDivElement & { _more?: boolean; _stick?: boolean }) | null;
  if (!box) return;
  const all = msgs.filter(inChat), list = all.slice(-shown); lastSender = null;
  const oh = box.scrollHeight, ot = box.scrollTop, fr = document.createDocumentFragment();
  list.forEach(m => fr.appendChild(node(m)));
  box.replaceChildren(fr);
  if (!list.length) box.appendChild(E("p", "empty", "Henüz mesaj yok. İlk mesajı sen yaz."));
  box._more = all.length > list.length || !(hist[peer]?.done);
  if (keep) box.scrollTop = box.scrollHeight - oh + ot;
  else { box._stick = true; box.scrollTop = box.scrollHeight }
  updSeen(); drawPin();
}

function addMsg(m: ChatMessage, quiet?: boolean): void {
  if (byId.has(m.id) || hid.has(m.id) || blk.has(m.sender)) return;
  byId.set(m.id, m); msgs.push(m);
  if (!m._pending) saveLocalCache();
  if (!quiet) renderList();
  const box = $("#msgs") as (HTMLDivElement & { _stick?: boolean }) | null;
  if (!box || !inChat(m)) return;
  const near = box._stick || m.sender === me?.id;
  const em = box.querySelector(".empty"); if (em) { em.remove(); lastSender = null }
  const nd = node(m); if (!quiet) nd.classList.add("pop"); box.appendChild(nd);
  if (near) { box.scrollTop = box.scrollHeight; box._stick = true }
  if (!m._pending && m.sender === peer) markRead();
  updSeen();
  if (typers[m.sender]) { clearTimeout(typers[m.sender]); delete typers[m.sender] }
  subUi();
}

let collapseCount = 0;
function collapse(el: HTMLElement | null): void {
  if (!el || !el.parentNode) return;
  collapseCount++; setTimeout(() => collapseCount--, 150);
  if (collapseCount > 8 || document.hidden) { el.remove(); return }
  const cs = getComputedStyle(el), own = parseFloat(cs.marginBottom) > 0;
  el.style.pointerEvents = "none"; el.style.overflow = "hidden"; el.style.height = el.offsetHeight + "px"; void el.offsetHeight;
  el.style.transition = "height .38s var(--sp),opacity .25s,transform .38s var(--sp),margin .38s var(--sp),padding .38s var(--sp)";
  el.style.height = "0"; el.style.opacity = "0"; el.style.transform = "scale(.85)";
  el.style.marginTop = "0"; el.style.marginBottom = own ? "0px" : "-8px"; el.style.paddingTop = "0"; el.style.paddingBottom = "0";
  setTimeout(() => el.remove(), 420);
}

function rmMsg(id: number, quiet?: boolean): void {
  if (pinMsg.delete(id)) drawPin();
  if (!byId.delete(id)) return;
  msgs = msgs.filter(x => x.id !== id); drawPin();
  const n = $<HTMLElement>('#msgs [data-id="' + id + '"]'); if (n) collapse(n);
  if (!quiet) renderList();
}

async function delMsg(m: ChatMessage): Promise<void> {
  try {
    const { data, error } = await sb.from("messages").delete().eq("id", m.id).select();
    if (error || !data || !data.length) throw 1;
    rmFile(m); rmMsg(m.id);
  } catch { toast("Mesaj silinemedi. Silme kuralı (SQL) eklenmemiş olabilir.") }
}

function viewImg(src: string): void {
  const v = E("div", "vw"), i = E("img"); i.src = src; v.appendChild(i); v.onclick = () => v.remove(); document.body.appendChild(v);
}

/* ---- YENİ SOHBET / GRUP / YÖNETİM ---- */
async function loadGroups(): Promise<void> {
  try {
    const { data } = await sb.from("groups").select("*");
    if (data) { groups = data as GroupInfo[]; saveLocalCache() }
  } catch { }
}

function banScreen(): void {
  clearInterval(poll);
  app.innerHTML = '<div class="auth-wrap"><div class="auth-bg"><div class="auth-orb o1"></div><div class="auth-orb o2"></div></div><div class="auth-card"><h1>Hesabın banlandı</h1><p class="mu">Bu hesap yönetici tarafından engellendi.</p><button class="go" id="bo">Çıkış yap</button></div></div>';
  $("#bo")!.onclick = () => sb.auth.signOut();
}

async function adm(fn: string, args: Record<string, unknown>, ok: string): Promise<void> {
  const { error } = await sb.rpc(fn, args);
  if (error) { toast("İşlem başarısız: " + error.message); return }
  toast(ok); await loadProfs(); renderList(); closeSheet();
}

function newChat(): void {
  if (!me) return;
  const s = mkSheet(), i = E("input", "fld"), go = E("button", "shb", "Ara"), out = E("p", "mu"), gb = E("button", "shb", "Grup kur");
  s.appendChild(E("div", "sg", "Kullanıcı adıyla ara")); i.placeholder = "kullanıcı adı"; i.autocapitalize = "off";
  go.onclick = async () => {
    const n = i.value.trim().toLowerCase(); if (!n) return;
    const { data } = await sb.rpc("find_user", { uname: n });
    const u = data?.[0] as Profile | undefined;
    if (!u) { out.textContent = "Böyle bir kullanıcı bulunamadı."; return }
    profs[u.id] = u; extra.add(u.id);
    if (u.id === me!.id) { closeSheet(); renderList(); openChat(u.id); return }
    showProfile(host, u, profileActions);
  };
  i.onkeydown = e => { if (e.key === "Enter") go.click() };
  gb.onclick = newGroup;
  const sf = E("button", "shb", "Kendime mesaj (Notlarım)");
  sf.onclick = () => { extra.add(me!.id); closeSheet(); renderList(); openChat(me!.id) };
  s.append(i, go, out, sf, gb);
}

function newGroup(): void {
  if (!me) return;
  const s = mkSheet(), n = E("input", "fld"), m = E("input", "fld"), b = E("button", "shb", "Grubu oluştur");
  s.appendChild(E("div", "sg", "Yeni grup")); n.placeholder = "Grup adı"; n.maxLength = 40;
  m.placeholder = "Üyeler: kullanıcı adları, virgülle (ali, veli)"; m.autocapitalize = "off";
  b.onclick = async () => {
    const name = n.value.trim(); if (!name) { toast("Grup adı yaz"); return }
    b.disabled = true; const ids: string[] = [], miss: string[] = [];
    for (const x of m.value.split(",").map(v => v.trim().toLowerCase()).filter(Boolean).slice(0, 30)) {
      const { data } = await sb.rpc("find_user", { uname: x });
      if (data?.[0]) ids.push(data[0].id); else miss.push(x);
    }
    const { data: g, error } = await sb.from("groups").insert({ name, owner: me!.id }).select().single();
    if (error) { toast("Grup kurulamadı"); b.disabled = false; return }
    await sb.from("group_members").insert([...new Set([me!.id, ...ids])].map(u => ({ group_id: g.id, user_id: u })));
    if (miss.length) toast("Bulunamadı: " + miss.join(", "));
    await loadGroups(); await loadProfs(); closeSheet(); renderList(); openChat("g:" + g.id);
  };
  s.append(n, m, b);
}

function openRoles(): void {
  const s = mkSheet(), q = E("input", "fld"), box = E("div");
  q.placeholder = "Kullanıcı ara"; q.autocapitalize = "off";
  s.append(E("div", "sg", "Rol yönetimi"), E("p", "mu", "Admin ve Developer kullanıcıları banlayıp hesabını silebilir."), q, box);
  const draw = () => {
    const t = q.value.trim().toLowerCase(), fr = document.createDocumentFragment();
    Object.values(profs).filter(u => u.id !== me?.id && u.role !== "owner" && u.username.includes(t)).sort((a, b) => a.username.localeCompare(b.username)).forEach(u => {
      const r = E("div", "row gcr"), d = E("div"), nb = E("b", "", u.username), rt = E("div", "rt");
      const nbu = () => { nb.replaceChildren(document.createTextNode(u.username)); const g = badge(u); if (g) nb.appendChild(g) }; nbu();
      d.appendChild(nb); r.append(av(u), d);
      const mk = (role: string, lbl: string) => {
        const w = E("div", "rl"), tg = E("button", "tg" + (u.role === role ? " on" : ""));
        tg.setAttribute("role", "switch"); w.append(E("span", "", lbl), tg); rt.appendChild(w); return { tg, role };
      };
      const A = mk("admin", "Admin"), D = mk("developer", "Developer");
      const syncBtns = () => { A.tg.classList.toggle("on", u.role === "admin"); D.tg.classList.toggle("on", u.role === "developer") };
      [A, D].forEach(x => x.tg.onclick = async () => {
        const prevRole = u.role, nr = prevRole === x.role ? "user" : x.role;
        u.role = nr; syncBtns(); nbu(); A.tg.disabled = D.tg.disabled = true;
        let { error } = await sb.rpc("owner_set_tag", { target: u.id, new_role: nr });
        if (error) {
          const direct = await sb.from("profiles").update({ role: nr }).eq("id", u.id).select("id").maybeSingle();
          if (!direct.error && direct.data) error = null;
        }
        A.tg.disabled = D.tg.disabled = false;
        if (error) { u.role = prevRole; syncBtns(); nbu(); toast("Değiştirilemedi: " + error.message); return }
        renderList();
      });
      r.appendChild(rt); fr.appendChild(r);
    });
    box.replaceChildren(fr);
  };
  q.oninput = draw; draw();
  loadProfs().then(() => { if (document.body.contains(box)) draw() }).catch(() => { });
}

function openGC(): void {
  const s = mkSheet(), q = E("input", "fld"), box = E("div");
  q.placeholder = "Kullanıcı ara"; q.autocapitalize = "off"; q.style.marginBottom = "12px";
  s.append(E("div", "sg", "Genel sohbet erişimi"), E("p", "mu", "Açık olanlar Genel sohbeti görüp yazabilir."), q, box);
  const draw = () => {
    const t = q.value.trim().toLowerCase(), fr = document.createDocumentFragment();
    Object.values(profs).filter(u => u.id !== me?.id && u.username.includes(t)).sort((a, b) => a.username.localeCompare(b.username)).forEach(u => {
      const r = E("div", "row gcr"), d = E("div"), nb = E("b", "", u.username), g = badge(u), st = u.role === "owner";
      if (g) nb.appendChild(g);
      d.append(nb, actLine(u, st ? "Her zaman açık" : u.banned ? "Banlı" : "")); r.append(av(u), d);
      if (!st) {
        const tg = E("button", "tg" + (u.gc_access !== false ? " on" : "")); tg.setAttribute("role", "switch");
        tg.onclick = async () => {
          const want = u.gc_access === false; tg.classList.toggle("on", want); tg.disabled = true;
          let { error } = await sb.rpc("owner_set_gc", { target: u.id, allow: want });
          if (error) {
            const direct = await sb.from("profiles").update({ gc_access: want }).eq("id", u.id).select("id").maybeSingle();
            if (!direct.error && direct.data) error = null;
          }
          tg.disabled = false;
          if (error) { tg.classList.toggle("on", !want); toast("Değiştirilemedi: " + error.message); return }
          u.gc_access = want;
        };
        r.appendChild(tg);
      }
      fr.appendChild(r);
    });
    box.replaceChildren(fr);
  };
  q.oninput = draw; draw();
}

function openAdmin(): void {
  const s = mkSheet(), q = E("input", "fld"), box = E("div");
  if (!canManage()) {
    const go = E("button", "shb", "Bul"), out = E("p", "mu"); q.placeholder = "kullanıcı adı"; q.autocapitalize = "off";
    go.onclick = async () => {
      const n = q.value.trim().toLowerCase(); if (!n) return;
      const { data } = await sb.rpc("find_user", { uname: n });
      const u = data?.[0] as Profile | undefined;
      if (!u) { out.textContent = "Böyle bir kullanıcı bulunamadı."; return }
      profs[u.id] = u; showProfile(host, u, profileActions);
    };
    q.onkeydown = e => { if (e.key === "Enter") go.click() };
    s.append(E("div", "sg", "Kullanıcı bul"), E("p", "mu", "Kullanıcı adını bildiğin kişiyi bulup banlayabilir, hesabını silebilirsin."), q, go, out);
    return;
  }
  s.append(E("div", "sg", "Tüm kullanıcılar (" + Object.keys(profs).length + ")"));
  q.placeholder = "Kullanıcı ara"; q.autocapitalize = "off"; q.style.marginBottom = "12px";
  const draw = () => {
    const t = q.value.trim().toLowerCase(), fr = document.createDocumentFragment();
    Object.values(profs).filter(u => u.username.includes(t)).sort((a, b) => a.username.localeCompare(b.username)).forEach(u => {
      const r = E("button", "row"), d = E("div"), nb = E("b", "", u.username), g = badge(u); if (g) nb.appendChild(g);
      d.append(nb, actLine(u, u.banned ? "Banlı" : u.gc_access === false ? "Genel sohbet kapalı" : ""));
      r.append(av(u), d); r.onclick = () => showProfile(host, u, profileActions); fr.appendChild(r);
    });
    box.replaceChildren(fr);
  };
  q.oninput = draw; draw(); s.append(q, box);
  loadProfs().then(() => { if (document.body.contains(box)) draw() }).catch(() => { });
}

/* ---- OTURUM & GERÇEK ZAMANLI ---- */
async function sync(full?: boolean): Promise<void> {
  if (!navigator.onLine) return;
  try {
    const { data } = await sb.from("messages").select("*").order("created_at", { ascending: false }).limit(full ? 150 : 40);
    if (!data || !data.length) return;
    const list = data as ChatMessage[];
    const ids = new Set(list.map(m => m.id));
    list.slice().reverse().forEach(m => addMsg(m, true));
    if (full) loadVotes(list.filter(m => m.kind === "poll").map(m => m.id));
    if (full) msgs.filter(x => !x._pending && !ids.has(x.id) && x.id >= list[list.length - 1].id).forEach(x => rmMsg(x.id, true));
    renderList();
  } catch { }
}

function subscribe(): void {
  if (!me) return;
  if (chan) sb.removeChannel(chan);
  chan = sb.channel("msgs")
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, async p => {
      const nm = p.new as ChatMessage;
      if (!profs[nm.sender]) await loadProfs();
      addMsg(nm);
    })
    .on("postgres_changes", { event: "DELETE", schema: "public", table: "messages" }, p => rmMsg((p.old as { id: number }).id))
    .on("postgres_changes", { event: "UPDATE", schema: "public", table: "messages" }, p => { if (p.new) applyEdit(p.new as ChatMessage) })
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "group_members", filter: "user_id=eq." + me.id }, async () => {
      await loadGroups(); await loadProfs(); renderList();
    })
    .subscribe();

  if (chan2) sb.removeChannel(chan2);
  chan2 = sb.channel("extras")
    .on("postgres_changes", { event: "*", schema: "public", table: "reactions" }, p => {
      if (p.eventType === "DELETE") { const o = p.old as { message_id?: number; user_id?: string }; if (o?.message_id != null && o.user_id) setRx(o.message_id, o.user_id, null) }
      else { const n = p.new as { message_id?: number; user_id?: string; emoji?: string }; if (n?.message_id != null && n.user_id && n.emoji) setRx(n.message_id, n.user_id, n.emoji, n.emoji) }
    })
    .on("postgres_changes", { event: "*", schema: "public", table: "pins" }, p => {
      if (p.eventType === "DELETE") { const id = (p.old as { message_id?: number })?.message_id; if (id != null) { pins.delete(id); drawPin(); upMeta(id) } }
      else { const n = p.new as { message_id?: number; pinned_by?: string; created_at: string }; if (n?.message_id != null) { pins.set(n.message_id, { message_id: n.message_id, pinned_by: n.pinned_by, created_at: n.created_at }); loadPinMsgs(); drawPin(); upMeta(n.message_id) } }
    })
    .on("postgres_changes", { event: "*", schema: "public", table: "dm_reads", filter: "peer=eq." + me.id }, p => {
      const n = p.new as { reader?: string; last_id?: number }; if (n?.reader && n.last_id != null) { reads[n.reader] = n.last_id; updSeen() }
    })
    .on("postgres_changes", { event: "*", schema: "public", table: "group_reads" }, p => {
      const n = p.new as { group_id?: string; reader?: string; last_id?: number }; if (n?.group_id && n.reader && n.last_id != null) { (greads[n.group_id] || (greads[n.group_id] = {}))[n.reader] = n.last_id; updSeen() }
    })
    .subscribe();

  if (chan4) sb.removeChannel(chan4);
  chan4 = sb.channel("polls").on("postgres_changes", { event: "*", schema: "public", table: "poll_votes" }, p => {
    if (p.eventType === "DELETE") { const o = p.old as { message_id?: number; user_id?: string }; if (o?.message_id != null && o.user_id) setVote(o.message_id, o.user_id, null) }
    else { const n = p.new as { message_id?: number; user_id?: string; opt?: number }; if (n?.message_id != null && n.user_id && n.opt != null) setVote(n.message_id, n.user_id, n.opt) }
  }).subscribe();

  presenceSub(); touchSeen();
  clearInterval(poll);
  poll = window.setInterval(async () => {
    if (!me || document.hidden) return;
    if (navigator.onLine && pendingLocalIds.size) await flushOutbox();
    try {
      if (++tick % 3 === 0) { await loadProfs(); await loadGroups(); if (banned()) return banScreen(); renderList() }
      await sync(false);
    } catch { }
  }, 30000);
}

function enter(u: UserRef): Promise<void> {
  if (entering && me && me.id === u.id) return entering;
  me = u;
  entering = (async () => {
    loadLocalCache(u.id);
    if (navigator.onLine) {
      await ensureProfile(u.id, (u.email || "").split("@")[0]);
      await Promise.all([loadProfs(), loadMsgs(), loadGroups(), loadExtras(), loadHid(), loadPrefs(), loadBlocks()]);
      dropHid(); dropBlk();
    }
    await restorePendingOutbox(u.id);
    baseUnread();
    loadVotes(msgs.filter(m => !m._pending && m.kind === "poll").map(m => m.id));
    if (banned()) { banScreen(); return }
    buildUI(); subscribe(); loadPins();
    if (navigator.onLine && pendingLocalIds.size) flushOutbox();
  })();
  return entering;
}

function cleanup(): void {
  entering = null; me = null; built = false;
  if (chan) { sb.removeChannel(chan); chan = null }
  clearInterval(poll);
  profs = {}; msgs = []; groups = []; peer = "all"; tick = 0; shown = 50; lastSender = null; hist = {};
  reads = {}; rx = {}; sentRead = {}; replyTo = null; greads = {}; pins.clear(); pinMsg.clear(); editing = null;
  hid = new Set(); sel = null; csel = null; pendingLocalIds.clear(); resetStickersCache();
  if (chan2) { sb.removeChannel(chan2); chan2 = null }
  if (chan3) { sb.removeChannel(chan3); chan3 = null }
  if (chan4) { sb.removeChannel(chan4); chan4 = null }
  if (typCh) { sb.removeChannel(typCh); typCh = null }
  online = new Set(); myRead = {}; prefs = {}; typers = {};
  extra.clear(); byId.clear(); rowMap.clear(); drawListDone = 0;
  app.classList.remove("open"); closeSheet(true); closeLiquidMenus(true);
}

let booted = false;
export function bootSohbet(rootEl: HTMLElement): void {
  app = rootEl;
  if (booted) return;
  booted = true;
  initPWA();
  initLiquidGlassPointer();

  window.addEventListener("popstate", () => {
    if (sel) selEnd();
    if (typCh) { sb.removeChannel(typCh); typCh = null }
    typers = {};
    app.classList.remove("open");
    const c = $("#chat"); if (c) { c.style.transition = ""; c.style.transform = "" }
    closeLiquidMenus(false);
  });

  let sx = 0, dx = 0, drag = false, t0 = 0;
  document.addEventListener("touchstart", e => {
    sx = e.touches[0].clientX; dx = 0; t0 = Date.now();
    drag = app.classList.contains("open") && sx < 30 && window.innerWidth < 800;
  }, { passive: true });
  document.addEventListener("touchmove", e => {
    if (!drag) return;
    dx = Math.max(0, e.touches[0].clientX - sx);
    const c = $("#chat"); if (c) { c.style.transition = "none"; c.style.transform = "translateX(" + dx + "px)" }
  }, { passive: true });
  const edgeReset = () => { drag = false; const c = $("#chat"); if (c) { c.style.transition = ""; c.style.transform = "" } };
  document.addEventListener("touchcancel", () => { if (drag) edgeReset() }, { passive: true });
  document.addEventListener("touchend", () => {
    if (!drag) return; drag = false;
    const c = $("#chat"); if (c) { c.style.transition = ""; c.style.transform = "" }
    if (dx > window.innerWidth * 0.3 || (dx > 40 && dx / Math.max(1, Date.now() - t0) > 0.55)) {
      app.classList.remove("open"); history.back();
    }
  }, { passive: true });

  window.addEventListener("online", () => {
    if (!me || !built) return;
    subUi(); updOfflineBar();
    flushOutbox().then(() => sync(true));
    if (chan3 && !document.hidden) chan3.track({ at: Date.now() });
    toast("Bağlantı sağlandı");
  });
  window.addEventListener("offline", () => {
    if (!me || !built) return;
    subUi(); updOfflineBar();
    toast("Çevrimdışı — yazılan mesajlar internet gelince iletilecek");
  });

  window.setInterval(() => { if (me && built && !document.hidden) touchSeen() }, 60000);
  document.addEventListener("visibilitychange", () => {
    if (!me || !built) return;
    if (document.hidden) { touchSeen(); if (chan3) chan3.untrack() }
    else {
      if (chan3 && navigator.onLine) chan3.track({ at: Date.now() });
      if (navigator.onLine) {
        flushOutbox().then(() => sync(true)).catch(() => { });
        markRead();
        loadProfs().then(renderList).catch(() => { });
      }
    }
  });
  window.addEventListener("pagehide", touchSeen);

  sb.auth.onAuthStateChange((ev, session) => {
    if (ev === "SIGNED_OUT" || !session) { cleanup(); showAuth() }
    else enter(session.user);
  });
  sb.auth.getSession().then(({ data }) => {
    if (data.session) enter(data.session.user); else showAuth();
  }).catch(() => showAuth());
}
