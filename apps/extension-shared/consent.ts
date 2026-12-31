import { DRAFT_DATABASE } from "../../packages/draft-storage/indexeddb.ts";

/** Raise it when what is processed changes: the person is then asked again. */
export const CONSENT_VERSION = 1;
export const WITHDRAWAL_CHANNEL = "issue-reporting-consent";
const DATABASE = "issue-reporting-consent";

function request<T>(pending: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    pending.onsuccess = () => resolve(pending.result);
    pending.onerror = () => reject(new Error("Storage failed"));
  });
}

async function withStore<T>(
  mode: IDBTransactionMode,
  work: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const open = indexedDB.open(DATABASE, 1);
  open.onupgradeneeded = () => {
    open.result.createObjectStore("consent");
  };
  const database = await request(open);
  try {
    const transaction = database.transaction("consent", mode);
    const done = new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(new Error("Storage failed"));
    });
    const result = await request(work(transaction.objectStore("consent")));
    await done;
    return result;
  } finally {
    database.close();
  }
}

/** Kept in the extension's own storage: no permission is needed for it. */
export async function consentGranted(): Promise<boolean> {
  return (await withStore("readonly", (store) => store.get("agreed"))) === CONSENT_VERSION;
}

export async function grantConsent(): Promise<void> {
  await withStore("readwrite", (store) => store.put(CONSENT_VERSION, "agreed"));
}

export async function revokeConsent(): Promise<void> {
  await withStore("readwrite", (store) => store.delete("agreed"));
}

/** Open review pages close their connection when asked, so this does not stay blocked. */
export async function eraseDrafts(): Promise<void> {
  await request(indexedDB.deleteDatabase(DRAFT_DATABASE));
}
