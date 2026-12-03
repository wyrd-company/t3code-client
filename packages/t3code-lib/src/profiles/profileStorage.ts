// ---
// relationships:
//   implements: profiles
// ---
import * as NodeFSP from "node:fs/promises";
import * as NodePath from "node:path";
import lockfile from "proper-lockfile";
import { sameCredentials, type CredentialStore } from "../auth/credentialStore.ts";
import { T3ConnectionError, T3Error, T3StorageError } from "../errors.ts";

/** Preserve decode/auth errors; classify backend I/O independently of transport. */
export function profileStore(store: CredentialStore, path: string, named = false): CredentialStore {
  async function local<T>(action: () => Promise<T>): Promise<T> {
    try {
      return await action();
    } catch (cause) {
      if (cause instanceof T3Error && !(cause instanceof T3ConnectionError)) throw cause;
      throw new T3StorageError(`Could not access profile credentials at ${path}.`, { cause });
    }
  }
  async function locked<T>(action: () => Promise<T>): Promise<T> {
    if (!named) return action();
    await NodeFSP.mkdir(NodePath.dirname(path), { recursive: true });
    const unlock = await lockfile.lock(path, {
      realpath: false,
      retries: { retries: 12, minTimeout: 25, maxTimeout: 500 },
    });
    try {
      return await action();
    } finally {
      await unlock();
    }
  }
  return {
    load: () => local(() => store.load()),
    save: (value) => local(() => locked(() => store.save(value))),
    clear: () => local(() => locked(() => store.clear())),
    ...(named
      ? {
          saveRenewal: (previous, value) =>
            local(() =>
              locked(async () => {
                if (store.saveRenewal !== undefined) return store.saveRenewal(previous, value);
                if (!sameCredentials(previous, await store.load())) return false;
                await store.save(value);
                return true;
              }),
            ),
        }
      : {}),
  };
}
