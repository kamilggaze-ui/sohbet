import { E, ico } from "./sohbetCore";

export interface ContextAction {
  label: string;
  icon: string;
  danger?: boolean;
  dividerBefore?: boolean;
  onClick: () => void;
}

export interface MsgContextOptions {
  currentReaction?: string;
  showReactions?: boolean;
  onReact: (emoji: string) => void;
  firstEmoji: (v: string) => string;
  actions: ContextAction[];
}

export function closeLiquidMenus(instant?: boolean): void {
  document.querySelectorAll(".lg-ov, .lg-ctx-ov").forEach(ov => {
    if (instant) { ov.remove(); return }
    if (ov.classList.contains("out")) return;
    ov.classList.add("out");
    ov.querySelectorAll(".lg-glass, .lg-ctx-focus").forEach(el => el.classList.add("out"));
    setTimeout(() => ov.remove(), 240);
  });
}

/* ---- FOTOĞRAF / VİDEO SEÇİCİ LİQUİD GLASS YÜZER PENCERE ---- */
export function openAttachPopover(
  anchor: HTMLElement,
  handlers: { onPhoto: () => void; onVideo: () => void; onPoll: () => void }
): void {
  closeLiquidMenus(true);
  const ov = E("div", "lg-ov");
  const pop = E("div", "lg-glass lg-pop");
  const rect = anchor.getBoundingClientRect();

  const popW = Math.min(248, window.innerWidth - 24);
  const left = Math.max(12, Math.min(rect.left, window.innerWidth - popW - 12));
  const bottom = Math.max(16, window.innerHeight - rect.top + 10);
  const ox = Math.max(12, Math.min(popW - 12, rect.left + rect.width / 2 - left));

  pop.style.left = left + "px";
  pop.style.bottom = bottom + "px";
  pop.style.setProperty("--ox", ox + "px");
  pop.style.setProperty("--oy", "100%");

  const close = (fn?: () => void) => {
    closeLiquidMenus(false);
    if (fn) setTimeout(fn, 40);
  };

  const addItem = (
    cls: string,
    iconName: string,
    title: string,
    sub: string,
    fn: () => void
  ) => {
    const btn = E("button", "lg-item");
    btn.type = "button";
    const ic = E("span", "lg-ic " + cls);
    ic.innerHTML = ico(iconName, 19);
    const tx = E("div", "lg-tx");
    tx.append(E("b", "", title), E("span", "", sub));
    btn.append(ic, tx);
    btn.onclick = () => close(fn);
    pop.appendChild(btn);
  };

  addItem("ph", "img", "Fotoğraf", "Galeriden veya kameradan seç", handlers.onPhoto);
  addItem("vd", "vid", "Video", "Video klibi paylaş", handlers.onVideo);
  addItem("pl", "poll", "Anket", "Soru ve seçenekler oluştur", handlers.onPoll);

  ov.onclick = e => { if (e.target === ov) close() };
  ov.appendChild(pop);
  document.body.appendChild(ov);
}

/* ---- MESAJ KÖŞESİNDEN ÇIKAN LİQUİD GLASS BAĞLAM MENÜSÜ ---- */
export function openMsgContextMenu(bubble: HTMLElement, opts: MsgContextOptions): void {
  closeLiquidMenus(true);
  const ov = E("div", "lg-ctx-ov");
  const rect = bubble.getBoundingClientRect();
  const isMe = bubble.classList.contains("me");
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const pad = 12;

  /* Odaklanan mesaj klonu (arka plan bulanıkken net önde görünür) */
  const clone = bubble.cloneNode(true) as HTMLElement;
  clone.classList.add("lg-ctx-focus");
  clone.classList.remove("pop", "rsw", "rgo", "fl");
  clone.querySelectorAll("video").forEach(v => { v.autoplay = false; v.pause() });
  clone.style.left = rect.left + "px";
  clone.style.top = Math.max(pad + 48, Math.min(rect.top, vh - Math.min(rect.height, vh * 0.55) - pad)) + "px";
  clone.style.width = rect.width + "px";
  clone.style.maxHeight = Math.round(vh * 0.52) + "px";
  clone.style.overflow = "hidden";
  clone.style.transformOrigin = (isMe ? "100%" : "0%") + " 50%";

  const cloneTop = parseFloat(clone.style.top);
  const cloneBottom = cloneTop + Math.min(rect.height, vh * 0.52);

  const menuW = Math.min(244, vw - pad * 2);
  const anchorLeft = isMe
    ? Math.max(pad, Math.min(rect.right - menuW, vw - menuW - pad))
    : Math.max(pad, Math.min(rect.left, vw - menuW - pad));

  const estItemH = 44;
  const estMenuH = Math.min(350, opts.actions.length * estItemH + 20);
  const showRx = opts.showReactions !== false;
  const emH = showRx ? 54 : 0;

  /* Dikey yerleştirme: öncelik balonun alt köşesi; sığmazsa üst köşesi */
  const spaceBelow = vh - cloneBottom - pad;
  const spaceAbove = cloneTop - pad;
  const placeBelow = spaceBelow >= estMenuH + 10 || spaceBelow >= spaceAbove;

  const menu = E("div", "lg-glass lg-ctx-menu");
  menu.style.left = anchorLeft + "px";
  menu.style.width = menuW + "px";
  menu.style.setProperty("--ox", isMe ? "92%" : "8%");

  if (placeBelow) {
    const top = Math.min(cloneBottom + 8, vh - estMenuH - pad);
    menu.style.top = Math.max(pad + emH + 8, top) + "px";
    menu.style.setProperty("--oy", "0%");
  } else {
    const bottom = Math.max(pad, vh - cloneTop + 8);
    menu.style.bottom = Math.min(bottom, vh - estMenuH - pad) + "px";
    menu.style.setProperty("--oy", "100%");
  }

  /* Emoji tepki kapsülü */
  let emBar: HTMLDivElement | null = null;
  if (showRx) {
    emBar = E("div", "lg-glass lg-ctx-em");
    const emW = Math.min(312, vw - pad * 2);
    const emLeft = isMe
      ? Math.max(pad, Math.min(rect.right - emW, vw - emW - pad))
      : Math.max(pad, Math.min(rect.left, vw - emW - pad));
    emBar.style.left = emLeft + "px";
    emBar.style.setProperty("--ox", isMe ? "90%" : "10%");
    emBar.style.setProperty("--oy", "100%");

    if (placeBelow) {
      emBar.style.top = Math.max(pad, cloneTop - 60) + "px";
    } else {
      const mTop = Math.max(pad, vh - parseFloat(menu.style.bottom || "0") - estMenuH);
      emBar.style.top = Math.max(pad, mTop - 62) + "px";
    }

    const emojis = ["❤️", "😂", "😮", "😢", "👍", "🔥"];
    emojis.forEach((em, idx) => {
      const b = E("button", "em" + (opts.currentReaction === em ? " on" : ""), em);
      b.type = "button";
      b.style.animationDelay = idx * 28 + "ms";
      b.onclick = () => { closeLiquidMenus(false); opts.onReact(em) };
      emBar!.appendChild(b);
    });

    const more = E("button", "em", "＋");
    more.type = "button";
    more.style.animationDelay = "170ms";
    emBar.appendChild(more);

    const customInp = E("input", "lg-em-inp");
    customInp.placeholder = "İstediğin emojiyi yaz…";
    customInp.style.display = "none";
    more.onclick = () => {
      customInp.style.display = "block";
      customInp.focus();
    };
    customInp.oninput = () => {
      const e = opts.firstEmoji(customInp.value);
      if (e) { closeLiquidMenus(false); opts.onReact(e) }
    };
    menu.appendChild(customInp);

    /* Parmağı emojiler üzerinde gezdirirken büyütme */
    let hot: HTMLButtonElement | null = null;
    const em6 = () => [...emBar!.querySelectorAll<HTMLButtonElement>(".em")].slice(0, 6);
    const stopDrag = () => {
      document.removeEventListener("pointermove", mv);
      document.removeEventListener("pointerup", up);
    };
    const mv = (ev: PointerEvent) => {
      if (!emBar || !document.body.contains(emBar)) { stopDrag(); return }
      const t = document.elementFromPoint(ev.clientX, ev.clientY);
      const em = t && t.closest ? t.closest<HTMLButtonElement>(".em") : null;
      const ls = em6();
      const i = em ? ls.indexOf(em) : -1;
      ls.forEach((b, k) => {
        b.classList.toggle("hot", k === i);
        b.classList.toggle("near", i >= 0 && Math.abs(k - i) === 1);
      });
      hot = i >= 0 ? em : null;
    };
    const up = () => {
      stopDrag();
      if (hot && emBar && document.body.contains(emBar)) hot.click();
    };
    document.addEventListener("pointermove", mv);
    document.addEventListener("pointerup", up);
  }

  /* Eylem listesi */
  opts.actions.forEach((act, idx) => {
    if (act.dividerBefore && idx > 0) menu.appendChild(E("div", "lg-sep"));
    const b = E("button", "lg-mi" + (act.danger ? " dng" : ""));
    b.type = "button";
    const sp = E("span", "", act.label);
    const ic = E("span");
    ic.innerHTML = ico(act.icon, 18);
    b.append(sp, ic);
    b.onclick = () => {
      closeLiquidMenus(false);
      setTimeout(() => act.onClick(), 35);
    };
    menu.appendChild(b);
  });

  ov.onclick = e => { if (e.target === ov) closeLiquidMenus(false) };
  ov.appendChild(clone);
  if (emBar) ov.appendChild(emBar);
  ov.appendChild(menu);
  document.body.appendChild(ov);
}

/* ---- LIQUID GLASS: basınca cam büyümesi ve parmağı izleyen ışık ---- */
let glassBound = false;
export function initLiquidGlassPointer(): void {
  if (glassBound) return;
  glassBound = true;
  const SEL = ".ib,.shb,.row,.seg button,.sw,.rc,.em,.sbx,.go,.lnk,.pick,.stt,.vp,.lg-item,.lg-mi,.auth-seg button";
  const NO = ".gcr,#tabs button,.srr";
  let cur: HTMLElement | null = null;
  let pid = -1;
  let x0 = 0;
  let y0 = 0;
  let mv = false;
  let t0 = 0;
  let hd = 0;
  const gkTimers = new WeakMap<HTMLElement, number>();

  const off = () =>
    document.documentElement.classList.contains("lite") ||
    window.matchMedia("(prefers-reduced-motion:reduce)").matches;

  const pos = (el: HTMLElement, x: number, y: number) => {
    const r = el.getBoundingClientRect();
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    if (!r.width || !r.height) return;
    el.style.setProperty("--px", (x - r.left - r.width / 2) * (w / r.width) + w / 2 + "px");
    el.style.setProperty("--py", (y - r.top - r.height / 2) * (h / r.height) + h / 2 + "px");
  };

  const rel = (el: HTMLElement, fast?: boolean) => {
    clearTimeout(hd);
    el.classList.remove("gp");
    el.classList.toggle("gf", !!fast);
    clearTimeout(gkTimers.get(el));
    const tid = window.setTimeout(() => {
      el.classList.remove("gl", "gf", "gz", "gs");
      el.style.removeProperty("--gt");
    }, 750);
    gkTimers.set(el, tid);
  };

  const show = (el: HTMLElement, x: number, y: number) => {
    clearTimeout(hd);
    clearTimeout(gkTimers.get(el));
    if (cur && cur !== el) rel(cur, true);
    cur = el;
    t0 = performance.now();
    el.style.setProperty("--gt", el.offsetWidth > 180 ? "scale(1.03)" : "scale(1.09)");
    el.classList.remove("gf", "gz");
    el.classList.toggle("gs", !!el.closest(".sh,.stpn,.selbar,.lg-glass,.auth-card"));
    el.classList.add("gl");
    pos(el, x, y);
    void el.offsetWidth;
    el.classList.add("gp");
    hd = window.setTimeout(() => {
      if (cur === el) el.classList.add("gz");
    }, 650);
  };

  const hide = (fast?: boolean) => {
    if (!cur) return;
    const el = cur;
    const left = 130 - (performance.now() - t0);
    cur = null;
    pid = -1;
    if (!fast && left > 0) setTimeout(() => rel(el), left);
    else rel(el, fast);
  };

  document.addEventListener("pointerdown", e => {
    if (e.button || off()) return;
    const target = e.target as HTMLElement | null;
    const el = target?.closest<HTMLElement>(SEL) || null;
    if (!el || el.matches(NO) || el.closest(NO)) return;
    pid = e.pointerId;
    x0 = e.clientX;
    y0 = e.clientY;
    mv = false;
    show(el, x0, y0);
  }, true);

  document.addEventListener("pointermove", e => {
    if (!cur || e.pointerId !== pid) return;
    if (!mv && Math.abs(e.clientX - x0) + Math.abs(e.clientY - y0) > 12) mv = true;
    if (mv) { hide(true); return }
    pos(cur, e.clientX, e.clientY);
  }, true);

  (["pointerup", "pointercancel"] as const).forEach(t =>
    document.addEventListener(t, e => { if (e.pointerId === pid) hide(false) }, true)
  );
  window.addEventListener("scroll", () => { if (cur) hide(true) }, true);
}
