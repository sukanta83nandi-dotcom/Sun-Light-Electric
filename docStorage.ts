import { Customer } from '../types';
import { Supplier } from '../types/supplier';

const IDB_DB_NAME = 'sle_erp_document_store';
const IDB_STORE_NAME = 'doc_payloads';
const IDB_VERSION = 1;
export const IDB_PREFIX = 'idb://';

const inMemoryPayloads = new Map<string, string>();
let dbPromise: Promise<IDBDatabase | null> | null = null;

const openDocDb = (): Promise<IDBDatabase | null> => {
  if (typeof window === 'undefined' || !window.indexedDB) {
    return Promise.resolve(null);
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    try {
      const request = window.indexedDB.open(IDB_DB_NAME, IDB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(IDB_STORE_NAME)) {
          db.createObjectStore(IDB_STORE_NAME, { keyPath: 'id' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });

  return dbPromise;
};

export const saveDocPayloadsBatch = async (
  entries: Array<{ id: string; dataUrl: string }>
): Promise<void> => {
  if (entries.length === 0) return;

  entries.forEach(({ id, dataUrl }) => {
    if (id && dataUrl) {
      inMemoryPayloads.set(id, dataUrl);
    }
  });

  const db = await openDocDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE_NAME, 'readwrite');
      const store = tx.objectStore(IDB_STORE_NAME);
      entries.forEach(({ id, dataUrl }) => {
        if (id && dataUrl) {
          store.put({ id, dataUrl });
        }
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
};

export const getDocPayloadFromIdb = async (docId: string): Promise<string | null> => {
  if (!docId) return null;
  const cached = inMemoryPayloads.get(docId);
  if (cached) return cached;

  const db = await openDocDb();
  if (!db) return null;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE_NAME, 'readonly');
      const store = tx.objectStore(IDB_STORE_NAME);
      const req = store.get(docId);
      req.onsuccess = () => {
        const val = req.result?.dataUrl || null;
        if (val) inMemoryPayloads.set(docId, val);
        resolve(val);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
};

/**
 * Safely writes to localStorage, preventing uncaught QuotaExceededError exceptions.
 */
export const safeSetLocalStorage = (key: string, value: string): boolean => {
  if (typeof window === 'undefined') return false;
  try {
    window.localStorage.setItem(key, value);
    return true;
  } catch (err) {
    console.warn(`localStorage write skipped for "${key}" (quota limit):`, err);
    return false;
  }
};

const isInlineDataUri = (val?: string): val is string =>
  Boolean(val && val.startsWith('data:') && val.length > 2048);

/**
 * Offloads large Base64 payloads on Supplier records to IndexedDB and saves
 * compact references (`idb://<docId>`) in `localStorage` so `sle_suppliers`
 * stays lightweight and never triggers QuotaExceededError.
 */
export const persistSuppliersSafely = (suppliers: Supplier[]): void => {
  const payloads: Array<{ id: string; dataUrl: string }> = [];

  const compactSuppliers: Supplier[] = suppliers.map((sup) => {
    const seenIds = new Set<string>();

    const compactDocs = sup.documents?.map((doc) => {
      if (doc.id && isInlineDataUri(doc.dataUrl)) {
        payloads.push({ id: doc.id, dataUrl: doc.dataUrl });
        seenIds.add(doc.id);
        return { ...doc, dataUrl: `${IDB_PREFIX}${doc.id}` };
      }
      return doc;
    });

    const compactSupportingDocs = sup.supportingDocuments?.map((sd) => {
      if (sd.id && isInlineDataUri(sd.fileUrl)) {
        if (!seenIds.has(sd.id)) {
          payloads.push({ id: sd.id, dataUrl: sd.fileUrl });
        }
        return { ...sd, fileUrl: `${IDB_PREFIX}${sd.id}` };
      }
      return sd;
    });

    return {
      ...sup,
      ...(compactDocs ? { documents: compactDocs } : {}),
      ...(compactSupportingDocs ? { supportingDocuments: compactSupportingDocs } : {}),
    };
  });

  if (payloads.length > 0) {
    void saveDocPayloadsBatch(payloads);
  }

  safeSetLocalStorage('sle_suppliers', JSON.stringify(compactSuppliers));
};

/**
 * Offloads large Base64 payloads on Customer records to IndexedDB and saves
 * compact references (`idb://<docId>`) in `localStorage`.
 */
export const persistCustomersSafely = (customers: Customer[]): void => {
  const payloads: Array<{ id: string; dataUrl: string }> = [];

  const compactCustomers: Customer[] = customers.map((cust) => {
    const seenIds = new Set<string>();

    const compactDocs = cust.documents?.map((doc) => {
      if (doc.id && isInlineDataUri(doc.dataUrl)) {
        payloads.push({ id: doc.id, dataUrl: doc.dataUrl });
        seenIds.add(doc.id);
        return { ...doc, dataUrl: `${IDB_PREFIX}${doc.id}` };
      }
      return doc;
    });

    const compactSupportingDocs = cust.supportingDocuments?.map((sd) => {
      if (sd.id && isInlineDataUri(sd.fileDataUrl)) {
        if (!seenIds.has(sd.id)) {
          payloads.push({ id: sd.id, dataUrl: sd.fileDataUrl });
        }
        return { ...sd, fileDataUrl: `${IDB_PREFIX}${sd.id}` };
      }
      return sd;
    });

    return {
      ...cust,
      ...(compactDocs ? { documents: compactDocs } : {}),
      ...(compactSupportingDocs ? { supportingDocuments: compactSupportingDocs } : {}),
    };
  });

  if (payloads.length > 0) {
    void saveDocPayloadsBatch(payloads);
  }

  safeSetLocalStorage('sle_customers', JSON.stringify(compactCustomers));
};

/**
 * Hydrates any `idb://<docId>` document references back to their stored Base64 data URLs.
 */
export const hydrateSuppliersFromIdb = async (
  suppliers: Supplier[]
): Promise<{ changed: boolean; suppliers: Supplier[] }> => {
  let changed = false;

  const hydrated = await Promise.all(
    suppliers.map(async (sup) => {
      let supChanged = false;

      const nextDocs = sup.documents
        ? await Promise.all(
            sup.documents.map(async (doc) => {
              if (doc.dataUrl?.startsWith(IDB_PREFIX)) {
                const resolved = await getDocPayloadFromIdb(doc.dataUrl.slice(IDB_PREFIX.length));
                if (resolved) {
                  supChanged = true;
                  return { ...doc, dataUrl: resolved };
                }
              }
              return doc;
            })
          )
        : undefined;

      const nextSupporting = sup.supportingDocuments
        ? await Promise.all(
            sup.supportingDocuments.map(async (sd) => {
              if (sd.fileUrl?.startsWith(IDB_PREFIX)) {
                const resolved = await getDocPayloadFromIdb(sd.fileUrl.slice(IDB_PREFIX.length));
                if (resolved) {
                  supChanged = true;
                  return { ...sd, fileUrl: resolved };
                }
              }
              return sd;
            })
          )
        : undefined;

      if (!supChanged) return sup;
      changed = true;
      return {
        ...sup,
        ...(nextDocs ? { documents: nextDocs } : {}),
        ...(nextSupporting ? { supportingDocuments: nextSupporting } : {}),
      };
    })
  );

  return { changed, suppliers: hydrated };
};

export const hydrateCustomersFromIdb = async (
  customers: Customer[]
): Promise<{ changed: boolean; customers: Customer[] }> => {
  let changed = false;

  const hydrated = await Promise.all(
    customers.map(async (cust) => {
      let custChanged = false;

      const nextDocs = cust.documents
        ? await Promise.all(
            cust.documents.map(async (doc) => {
              if (doc.dataUrl?.startsWith(IDB_PREFIX)) {
                const resolved = await getDocPayloadFromIdb(doc.dataUrl.slice(IDB_PREFIX.length));
                if (resolved) {
                  custChanged = true;
                  return { ...doc, dataUrl: resolved };
                }
              }
              return doc;
            })
          )
        : undefined;

      const nextSupporting = cust.supportingDocuments
        ? await Promise.all(
            cust.supportingDocuments.map(async (sd) => {
              if (sd.fileDataUrl?.startsWith(IDB_PREFIX)) {
                const resolved = await getDocPayloadFromIdb(
                  sd.fileDataUrl.slice(IDB_PREFIX.length)
                );
                if (resolved) {
                  custChanged = true;
                  return { ...sd, fileDataUrl: resolved };
                }
              }
              return sd;
            })
          )
        : undefined;

      if (!custChanged) return cust;
      changed = true;
      return {
        ...cust,
        ...(nextDocs ? { documents: nextDocs } : {}),
        ...(nextSupporting ? { supportingDocuments: nextSupporting } : {}),
      };
    })
  );

  return { changed, customers: hydrated };
};
