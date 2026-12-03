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
  async function locked<T>(action: (checkLock: () => void) => Promise<T>): Promise<T> {
    if (!named) return action(() => {});
    await NodeFSP.mkdir(NodePath.dirname(path), { recursive: true });
    let compromised: Error | undefined;
    function checkLock() {
      if (compromised !== undefined) throw compromised;
    }
    const unlock = await lockfile.lock(path, {
      realpath: false,
      stale: 10_000,
      retries: { retries: 26, minTimeout: 50, maxTimeout: 500 },
      onCompromised: (error) => {
        compromised = error;
      },
    });
    try {
      const result = await action(checkLock);
      checkLock();
      return result;
    } finally {
      if (compromised === undefined) await unlock();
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
              locked(async (checkLock) => {
                if (store.saveRenewal !== undefined) return store.saveRenewal(previous, value);
                if (!sameCredentials(previous, await store.load())) return false;
                checkLock();
                await store.save(value);
                return true;
              }),
            ),
        }
      : {}),
  };
}
