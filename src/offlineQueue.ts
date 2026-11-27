export interface QueuedTarget {
  receiver?: string | null;
  group_id?: string | null;
}

export interface QueuedMessage {
  localId: string;
  userId: string;
  chatKey: string;
  target: QueuedTarget;
  kind: "text" | "image" | "video" | "audio" | "sticker" | "poll";
  body?: string;
  reply_to?: number | null;
  file?: Blob | null;
  fileName?: string;
  fileType?: string;
  thumb?: Blob | null;
  audioTag?: string;
  stickerUrl?: string;
  created_at: string;
  status: "queued" | "sending";
}

const DB_NAME = "sohbet_offline_v1";
const STORE_NAME = "outbox";
const LS_FALLBACK_KEY = "sohbet_outbox_fallback_v1";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: "localId" });
        store.createIndex("userId", "userId", { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error("IndexedDB open failed"));
  });
}

function readFallback(): QueuedMessage[] {
  try {
    const raw = localStorage.getItem(LS_FALLBACK_KEY);
    return raw ? (JSON.parse(raw) as QueuedMessage[]) : [];
  } catch {
    return [];
  }
}

function writeFallback(items: QueuedMessage[]): void {
  try {
    const serializable = items.filter(i => !i.file && !i.thumb);
    localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify(serializable));
  } catch {
    // Ignore quota errors in fallback
  }
}

export async function getQueuedMessages(userId: string): Promise<QueuedMessage[]> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const idx = store.index("userId");
      const req = idx.getAll(userId);
      req.onsuccess = () => {
        const list = (req.result || []) as QueuedMessage[];
        list.sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
        resolve(list);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return readFallback()
      .filter(i => i.userId === userId)
      .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
  }
}

export async function enqueueMessage(item: QueuedMessage): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put(item);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    const list = readFallback().filter(i => i.localId !== item.localId);
    list.push(item);
    writeFallback(list);
  }
}

export async function dequeueMessage(localId: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).delete(localId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    writeFallback(readFallback().filter(i => i.localId !== localId));
  }
}
