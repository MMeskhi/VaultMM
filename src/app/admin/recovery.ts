import { useEffect, useRef, useState } from "react";
import type { AlbumInput } from "@/catalog/album";
import type { Staged } from "./photos";

type Snapshot = {
  album: AlbumInput;
  updated?: string;
  removed: string[];
  pageOrder?: string[];
  dismissed?: string[];
  swapped?: boolean;
  scanFile?: File;
  pictures: Staged[];
};

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("vaultmm-editor", 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore("draft");
      request.result.createObjectStore("media");
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function transaction(
  db: IDBDatabase,
  mode: IDBTransactionMode,
  work: (draft: IDBObjectStore, media: IDBObjectStore) => void,
  expected?: { key: string; revision?: string },
) {
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(["draft", "media"], mode);
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
    const draft = tx.objectStore("draft");
    function apply() {
      try {
        work(draft, tx.objectStore("media"));
      } catch (error) {
        tx.abort();
        reject(error);
      }
    }
    if (!expected) return apply();
    // Check and write in one transaction. Another tab may have taken over
    // this draft since we loaded it, including while a save was in flight.
    const current = draft.get(expected.key);
    current.onsuccess = () => {
      if (current.result?.revision !== expected.revision) {
        reject(new Error("conflict"));
        tx.abort();
      } else apply();
    };
  });
}

export async function unfinished(hosted: boolean) {
  const prefix = hosted ? "owner:" : "local:";
  const connection = await open();
  try {
    const list: { id: string; title: string }[] = [];
    await transaction(connection, "readonly", (draft) => {
      const request = draft.openCursor(
        IDBKeyRange.bound(prefix, `${prefix}\uffff`),
      );
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) return;
        const id = String(cursor.key).slice(prefix.length);
        const { title, artist } = cursor.value.album;
        list.push({
          id,
          title:
            [title, artist].filter(Boolean).join(" — ") || "Untitled album",
        });
        cursor.continue();
      };
    });
    return list;
  } finally {
    connection.close();
  }
}

export function useRecovery(key: string, snapshot: Snapshot, dirty: boolean) {
  const db = useRef<IDBDatabase | null>(null);
  const revision = useRef<string | undefined>(undefined);
  const media = useRef<Pick<Snapshot, "pictures" | "scanFile"> | null>(null);
  const [ready, setReady] = useState(false);
  const [pending, setPending] = useState<Snapshot>();
  const [status, setStatus] = useState("");
  const finishing = useRef(false);
  const unavailable =
    "Recovery unavailable on this device. Save before leaving.";
  useEffect(() => {
    let active = true;
    async function load() {
      const connection = await open();
      if (!active) {
        connection.close();
        return;
      }
      db.current = connection;
      let data: IDBRequest | undefined;
      let files: IDBRequest | undefined;
      await transaction(connection, "readonly", (draft, media) => {
        data = draft.get(key);
        files = media.get(key);
      });
      if (active && data?.result) {
        revision.current = data.result.revision;
        setPending({ ...data.result, ...files?.result });
      }
    }
    load()
      .catch(() => {
        if (active) setStatus(unavailable);
      })
      .finally(() => {
        if (active) setReady(true);
      });
    return () => {
      active = false;
      db.current?.close();
      db.current = null;
    };
  }, [key]);

  async function clear() {
    media.current = null;
    if (db.current)
      await transaction(
        db.current,
        "readwrite",
        (draft, media) => {
          draft.delete(key);
          media.delete(key);
        },
        { key, revision: revision.current },
      );
    revision.current = undefined;
  }
  async function discard() {
    try {
      await clear();
      setStatus("");
    } catch {
      setStatus(unavailable);
    }
    setPending(undefined);
  }
  async function finish() {
    finishing.current = true;
    await clear().catch(() => {});
  }
  async function copyAsNew(copy: Snapshot) {
    if (!db.current) throw new Error();
    const { pictures, scanFile, ...values } = copy;
    const target = `${key.split(":")[0]}:new`;
    await transaction(
      db.current,
      "readwrite",
      (draft, media) => {
        // add() refuses to replace an unfinished new album.
        draft.add({ ...values, revision: crypto.randomUUID() }, target);
        media.put({ pictures, scanFile }, target);
        draft.delete(key);
        media.delete(key);
      },
      { key, revision: revision.current },
    );
  }

  useEffect(() => {
    if (!dirty) return;
    function warn(event: BeforeUnloadEvent) {
      if (finishing.current) return;
      event.preventDefault();
      event.returnValue = true;
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  useEffect(() => {
    const connection = db.current;
    if (!connection || !ready || pending || finishing.current) return;
    const { pictures, scanFile, ...values } = snapshot;
    if (!dirty && !media.current) return;
    let active = true;
    let written = false;
    function save() {
      if (written || !connection || finishing.current) return;
      written = true;
      const changed =
        media.current?.pictures !== pictures ||
        media.current?.scanFile !== scanFile;
      // Transactions on these stores are serialized, including the final delete.
      const expected = { key, revision: revision.current };
      const next = dirty ? crypto.randomUUID() : undefined;
      const result = transaction(
        connection,
        "readwrite",
        (draft, files) => {
          if (!dirty) {
            draft.delete(key);
            files.delete(key);
            return;
          }
          draft.put({ ...values, revision: next }, key);
          if (changed)
            files.put(
              {
                pictures: pictures.map(
                  ({
                    key,
                    file,
                    source,
                    crop,
                    archive,
                    automatic,
                    review,
                    pageId,
                    keepRatio,
                    correction,
                  }) => ({
                    key,
                    file,
                    source,
                    crop,
                    archive,
                    automatic,
                    review,
                    pageId,
                    keepRatio,
                    correction,
                  }),
                ),
                scanFile,
              },
              key,
            );
        },
        expected,
      );
      revision.current = next;
      media.current = dirty ? { pictures, scanFile } : null;
      result
        .then(() => {
          if (active) setStatus(dirty ? "Backed up on this device" : "");
        })
        .catch((error) => {
          if (revision.current === next) revision.current = expected.revision;
          media.current = null;
          setStatus(
            error?.message === "conflict"
              ? "Backup changed in another tab. Save before leaving."
              : unavailable,
          );
        });
    }
    function hidden() {
      if (document.visibilityState === "hidden") save();
    }
    setStatus("Backing up…");
    const timer = setTimeout(save, 250);
    document.addEventListener("visibilitychange", hidden);
    window.addEventListener("pagehide", save);
    return () => {
      active = false;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", hidden);
      window.removeEventListener("pagehide", save);
    };
  }, [key, snapshot, ready, pending, dirty]);
  return {
    ready,
    pending,
    resume: () => setPending(undefined),
    discard,
    finish,
    status,
    copyAsNew,
  };
}

const sessionKey = "vaultmm-session";
export async function forgetCopies(hosted: boolean, ids: string[]) {
  try {
    const recent: string[] = JSON.parse(
      sessionStorage.getItem(sessionKey) ?? "[]",
    );
    sessionStorage.setItem(
      sessionKey,
      JSON.stringify(recent.filter((id) => !ids.includes(id))),
    );
  } catch {
    // Session storage can be disabled independently of IndexedDB.
  }
  const db = await open();
  try {
    await transaction(db, "readwrite", (draft, media) => {
      for (const id of ids) {
        const key = (hosted ? "owner:" : "local:") + id;
        draft.delete(key);
        media.delete(key);
      }
    });
  } finally {
    db.close();
  }
}

export function useSession() {
  const [ids, setIds] = useState<string[]>([]);
  useEffect(() => {
    try {
      setIds(JSON.parse(sessionStorage.getItem(sessionKey) ?? "[]"));
    } catch {
      /* The editor also works with browser storage disabled. */
    }
  }, []);
  function record(id: string) {
    try {
      sessionStorage.setItem(
        sessionKey,
        JSON.stringify([id, ...ids.filter((i) => i !== id)].slice(0, 50)),
      );
    } catch {
      /* Saved drafts remain available in the catalog. */
    }
  }
  function end() {
    setIds([]);
    try {
      sessionStorage.removeItem(sessionKey);
    } catch {}
  }
  return { ids, record, end };
}
