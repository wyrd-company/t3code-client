// ---
// relationships:
//   implements: configuration
//   references: profiles
// ---
import * as NodeFSP from "node:fs/promises";
import { ProfileManager, vaultCredentialSource } from "@wyrd-company/t3code-lib";
import type { Settings } from "./load.ts";

export function configuredProfiles(profiles: ProfileManager, settings: Settings): ProfileManager {
  if (settings["credential-store"] === "file") return profiles;
  const { auth, "ca-file": caFile, ...vault } = settings.vault;
  const token = auth.mode === "token" ? auth.token : undefined;
  return new ProfileManager({
    configDir: profiles.configDir,
    credentialSource: vaultCredentialSource({
      ...vault,
      ...(caFile === undefined ? {} : { caFile }),
      ...(token === undefined
        ? {}
        : { token: () => ("file" in token ? readTokenFile(token.file) : token.value) }),
    }),
  });
}

async function readTokenFile(path: string): Promise<string> {
  return (await NodeFSP.readFile(path, "utf8")).replace(/\r?\n$/, "");
}

export function redactSettings(settings: Settings): Settings {
  if (
    settings["credential-store"] === "file" ||
    settings.vault.auth.mode !== "token" ||
    !("value" in settings.vault.auth.token)
  ) {
    return settings;
  }
  return {
    ...settings,
    vault: {
      ...settings.vault,
      auth: { mode: "token", token: { value: "<redacted>" } },
    },
  };
}
