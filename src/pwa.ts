import { registerSW } from "virtual:pwa-register";
import { E, ico, toast } from "./sohbetCore";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

let deferredPrompt: BeforeInstallPromptEvent | null = null;
let installed = false;
let isIOSDevice = false;
let initialized = false;
const listeners = new Set<() => void>();

function notify(): void {
  listeners.forEach(fn => fn());
}

export function initPWA(): void {
  if (initialized) return;
  initialized = true;

  try {
    registerSW({ immediate: true });
  } catch { }

  const checkStandalone = () =>
    window.matchMedia("(display-mode: standalone)").matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true;

  installed = checkStandalone();
  const ua = window.navigator.userAgent.toLowerCase();
  isIOSDevice = /iphone|ipad|ipod/.test(ua);

  window.addEventListener("beforeinstallprompt", e => {
    e.preventDefault();
    deferredPrompt = e as BeforeInstallPromptEvent;
    notify();
  });

  window.addEventListener("appinstalled", () => {
    installed = true;
    deferredPrompt = null;
    notify();
    toast("Uygulama cihaza yüklendi");
  });

  const mq = window.matchMedia("(display-mode: standalone)");
  if (mq.addEventListener) {
    mq.addEventListener("change", e => {
      if (e.matches) {
        installed = true;
        deferredPrompt = null;
        notify();
      }
    });
  }
}

export function isPWAInstalled(): boolean {
  return installed;
}

export function isPWAInstallable(): boolean {
  return !installed && (!!deferredPrompt || isIOSDevice);
}

export function onPWAStateChange(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

function showInstallGuideModal(): void {
  document.querySelectorAll(".lg-inst-ov").forEach(el => el.remove());
  const ov = E("div", "lg-ctx-ov lg-inst-ov");
  const card = E("div", "lg-glass lg-inst-card");

  const close = () => {
    if (ov.classList.contains("out")) return;
    ov.classList.add("out");
    card.classList.add("out");
    setTimeout(() => ov.remove(), 220);
  };

  const title = E("div", "lg-inst-t", isIOSDevice ? "Ana Ekrana Ekle" : "Uygulama Olarak Yükle");
  const desc = E("p", "lg-inst-p");
  if (isIOSDevice) {
    desc.innerHTML =
      "1. Safari alt çubuğunda <b>Paylaş</b> simgesine dokun.<br>" +
      "2. Aşağı kaydır ve <b>Ana Ekrana Ekle</b> seçeneğine dokun.";
  } else {
    desc.innerHTML =
      "Tarayıcı adres çubuğundaki <b>Yükle</b> simgesine veya menüden <b>Uygulamayı yükle</b> seçeneğine dokunarak masaüstü/ana ekran uygulaması olarak kullanabilirsin.";
  }

  const btn = E("button", "shb", "Tamam");
  btn.type = "button";
  btn.onclick = close;

  card.append(title, desc, btn);
  ov.onclick = e => { if (e.target === ov) close() };
  ov.appendChild(card);
  document.body.appendChild(ov);
}

export async function triggerPWAInstall(): Promise<void> {
  if (installed) return;
  if (deferredPrompt) {
    try {
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === "accepted") {
        installed = true;
        deferredPrompt = null;
        notify();
      }
      return;
    } catch { }
  }
  showInstallGuideModal();
}

export function createInstallIconBtn(): HTMLButtonElement {
  const b = E("button", "ib pwa-ib");
  b.type = "button";
  b.setAttribute("aria-label", "Uygulamayı yükle");
  b.title = "Uygulamayı yükle";
  b.innerHTML = ico("download", 20);
  b.style.display = isPWAInstallable() ? "grid" : "none";
  b.onclick = () => { triggerPWAInstall() };
  return b;
}
