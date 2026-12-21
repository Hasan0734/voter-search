/**
 * IndexedDB storage — datasets live in the user's own browser.
 *
 * Each uploaded PDF is one Dataset record (metadata + all voter records).
 * Data is per-browser AND per-domain: hosting on a new domain starts empty
 * (use JSON backup/restore to move data). Nothing is sent to a server.
 *
 * Future backend note: swap these functions for API calls and the UI
 * does not need to change — they already return Promises.
 */

import type { Dataset } from "./types";

const DB_NAME = "voter-list-db";
const DB_VERSION = 1;
const STORE = "datasets";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: "id" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function tx<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const transaction = db.transaction(STORE, mode);
        const request = run(transaction.objectStore(STORE));
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
        transaction.oncomplete = () => db.close();
        transaction.onerror = () => reject(transaction.error);
      }),
  );
}

export async function loadDatasets(): Promise<Dataset[]> {
  if (typeof indexedDB === "undefined") return [];
  const all = await tx<Dataset[]>("readonly", (store) => store.getAll());
  return all.sort((a, b) => a.uploadedAt - b.uploadedAt);
}

export async function saveDataset(dataset: Dataset): Promise<void> {
  await tx("readwrite", (store) => store.put(dataset));
}

export async function deleteDataset(id: string): Promise<void> {
  await tx("readwrite", (store) => store.delete(id));
}

export async function clearAllDatasets(): Promise<void> {
  await tx("readwrite", (store) => store.clear());
}

/** Identity of an area, used to replace (not duplicate) on re-upload. */
export function datasetKey(dataset: Pick<Dataset, "meta" | "fileName">): string {
  const m = dataset.meta;
  const areaKey = [m.areaCode, m.areaName, m.union, m.ward, m.listType]
    .filter(Boolean)
    .join("|");
  return areaKey || dataset.fileName;
}
