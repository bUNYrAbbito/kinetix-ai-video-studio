import type { VideoJob } from "@/types/video";

const DB_NAME = "kinetix_library_v1";
const DB_VERSION = 1;
const STORE_NAME = "videos";

interface DemoVideoRecord {
  id: string;
  job: VideoJob;
  blob?: Blob;
  thumbnailDataUrl?: string;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB is not available in this browser."));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () =>
      reject(req.error ?? new Error("Failed to open local video storage."));
  });
}

export async function saveDemoJob(
  job: VideoJob,
  blob: Blob,
  thumbnailDataUrl?: string
): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    const record: DemoVideoRecord = {
      id: job.id,
      job: {
        ...job,
        // Never persist ephemeral object URLs in IndexedDB
        videoUrl: undefined,
        thumbnailUrl: thumbnailDataUrl ?? job.thumbnailUrl,
      },
      blob,
      thumbnailDataUrl,
    };
    store.put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("Failed to save video."));
  });
  db.close();
}

export async function loadDemoJobs(): Promise<
  Array<{ job: VideoJob; objectUrl?: string }>
> {
  if (typeof indexedDB === "undefined") return [];
  const db = await openDb();
  const records = await new Promise<DemoVideoRecord[]>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const store = tx.objectStore(STORE_NAME);
    const req = store.getAll();
    req.onsuccess = () => resolve((req.result as DemoVideoRecord[]) ?? []);
    req.onerror = () =>
      reject(req.error ?? new Error("Failed to read videos."));
  });
  db.close();

  return records
    .map((record) => {
      const objectUrl = record.blob
        ? URL.createObjectURL(record.blob)
        : undefined;
      return {
        job: {
          ...record.job,
          videoUrl: objectUrl,
          thumbnailUrl: record.thumbnailDataUrl ?? record.job.thumbnailUrl,
        },
        objectUrl,
      };
    })
    .sort(
      (a, b) =>
        new Date(b.job.createdAt).getTime() -
        new Date(a.job.createdAt).getTime()
    );
}

export async function deleteDemoJob(id: string): Promise<void> {
  if (typeof indexedDB === "undefined") return;
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    store.delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () =>
      reject(tx.error ?? new Error("Failed to delete video."));
  });
  db.close();
}

export async function clearAllDemoJobs(): Promise<void> {
  if (typeof indexedDB === "undefined") return;
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () =>
      reject(tx.error ?? new Error("Failed to clear videos."));
  });
  db.close();
}
