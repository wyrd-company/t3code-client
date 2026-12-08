// ---
// relationships:
//   implements: library
// ---
import { ZodError } from "zod";
import { T3DecodeError } from "../errors.ts";
import { isUnknownVariant } from "../schemas/common.ts";
import type {
  ModelCapabilityProfiles,
  ServerProviderModel,
  ServerProviderWorkspaceSnapshot,
} from "../schemas/provider.ts";
import type { DecodedStreamItem } from "./streamItems.ts";
import type {
  ServerConfigStreamCompactSnapshotEvent,
  ServerConfigStreamEvent,
} from "../schemas/server.ts";

/** Configuration events with model option descriptors restored inline. */
export type ServerConfigWatchEvent = Exclude<
  ServerConfigStreamEvent,
  ServerConfigStreamCompactSnapshotEvent
>;

interface ProviderCatalog {
  readonly models?: ServerProviderModel[] | undefined;
  readonly workspaceSnapshots?: ServerProviderWorkspaceSnapshot[] | undefined;
}

function expandModels(
  models: ServerProviderModel[],
  profiles: ModelCapabilityProfiles,
): ServerProviderModel[] {
  return models.map((model) => {
    const { capabilities } = model;
    if (capabilities == null || capabilities.optionProfileId === undefined) return model;
    const { optionProfileId, ...inline } = capabilities;
    const descriptors = Object.hasOwn(profiles, optionProfileId)
      ? profiles[optionProfileId]
      : undefined;
    return {
      ...model,
      capabilities:
        descriptors === undefined ? inline : { ...inline, optionDescriptors: descriptors },
    };
  });
}

/** Expand only sent lists so a provider delta can still inherit an omitted list. */
function expandProviders<T extends ProviderCatalog>(
  providers: T[],
  profiles: ModelCapabilityProfiles | undefined,
): T[] {
  if (profiles === undefined) return providers;
  return providers.map((provider) => ({
    ...provider,
    ...(provider.models === undefined ? {} : { models: expandModels(provider.models, profiles) }),
    ...(provider.workspaceSnapshots === undefined
      ? {}
      : {
          workspaceSnapshots: provider.workspaceSnapshots.map((snapshot) =>
            snapshot.models === undefined
              ? snapshot
              : { ...snapshot, models: expandModels(snapshot.models, profiles) },
          ),
        }),
  }));
}

function expandProviderPayload<T extends ProviderCatalog>(
  payload: {
    providers: T[];
    modelCapabilityProfiles?: ModelCapabilityProfiles | undefined;
  } & Record<string, unknown>,
) {
  const { modelCapabilityProfiles, providers, ...rest } = payload;
  return modelCapabilityProfiles === undefined
    ? payload
    : { ...rest, providers: expandProviders(providers, modelCapabilityProfiles) };
}

export function expandServerConfigEvent(
  event: ServerConfigStreamEvent,
): DecodedStreamItem<ServerConfigWatchEvent> {
  if (isUnknownVariant<"type">(event)) return event;
  switch (event.type) {
    case "compactSnapshot": {
      const { modelCapabilityProfiles, providers, settings, ...config } = event.config;
      if (settings === undefined) {
        return {
          kind: "decode-error",
          error: new T3DecodeError(
            "subscribeServerConfig",
            new ZodError([
              { code: "custom", path: ["config", "settings"], message: "Expected full settings" },
            ]),
            event,
          ),
        };
      }
      return {
        ...event,
        type: "snapshot",
        config: {
          ...config,
          settings,
          providers: expandProviders(providers, modelCapabilityProfiles),
        },
      };
    }
    case "providerStatuses":
      return { ...event, payload: expandProviderPayload(event.payload) };
    case "providerStatusDeltas":
      return { ...event, payload: expandProviderPayload(event.payload) };
    default:
      return event;
  }
}
