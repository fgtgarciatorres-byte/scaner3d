import type { SavedScan } from "./types";

const DB_NAME = "volum";
const STORE = "scans";
const MAX_SCANS = 12;

let memory: SavedScan[] | null = null;

function asF32(value: ArrayLike<number> | Float32Array): Float32Array {
  return value instanceof Float32Array ? value : new Float32Array(value);
}

function asU32(value: ArrayLike<number> | Uint32Array): Uint32Array {
  return value instanceof Uint32Array ? value : new Uint32Array(value);
}

function normalize(raw: SavedScan): SavedScan {
  return {
    ...raw,
    positions: asF32(raw.positions),
    normals: asF32(raw.normals),
    colors: asF32(raw.colors),
    indices: asU32(raw.indices),
  };
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function canUseIdb(): Promise<boolean> {
  if (typeof indexedDB === "undefined") return false;
  try {
    const db = await openDb();
    db.close();
    return true;
  } catch {
    return false;
  }
}

export async function listScans(): Promise<SavedScan[]> {
  if (!(await canUseIdb())) {
    return (memory ?? []).slice().sort((a, b) => b.createdAt - a.createdAt);
  }
  const db = await openDb();
  const rows = await new Promise<SavedScan[]>((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const request = tx.objectStore(STORE).getAll();
    request.onsuccess = () => resolve((request.result as SavedScan[]).map(normalize));
    request.onerror = () => reject(request.error);
  });
  db.close();
  rows.sort((a, b) => b.createdAt - a.createdAt);
  return rows;
}

export async function saveScan(scan: SavedScan): Promise<void> {
  if (!(await canUseIdb())) {
    memory = [scan, ...(memory ?? []).filter((item) => item.id !== scan.id)].slice(0, MAX_SCANS);
    return;
  }
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(scan);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  const all = await new Promise<SavedScan[]>((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const request = tx.objectStore(STORE).getAll();
    request.onsuccess = () => resolve(request.result as SavedScan[]);
    request.onerror = () => reject(request.error);
  });
  if (all.length > MAX_SCANS) {
    all.sort((a, b) => a.createdAt - b.createdAt);
    const extra = all.slice(0, all.length - MAX_SCANS);
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      const store = tx.objectStore(STORE);
      for (const row of extra) store.delete(row.id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }
  db.close();
}

export async function deleteScan(id: string): Promise<void> {
  if (!(await canUseIdb())) {
    memory = (memory ?? []).filter((item) => item.id !== id);
    return;
  }
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}
