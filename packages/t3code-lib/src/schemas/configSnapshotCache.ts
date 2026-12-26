import { canonicalJsonDigest } from "./canonicalDigest.ts";
import type { ServerConfig, ServerConfigStreamSnapshotUnchangedEvent } from "./server.ts";

/** Fingerprint a full stock config snapshot for a subscription with the same options. */
export function serverConfigSnapshotDigest(config: ServerConfig): string {
  const {
    serverTime: _serverTime,
    lastEventLoopStall: _stall,
    environmentThemes: _themes,
    usageLimitSources: _sources,
    hostPressure: _pressure,
    providers,
    ...base
  } = config;
  return canonicalJsonDigest({
    ...base,
    providers: providers.map((provider) => {
      const {
        checkedAt: _checkedAt,
        loadedCatalogDigest: _loadedCatalogDigest,
        slashCommands,
        skills,
        usageLimits,
        versionAdvisory,
        ...stable
      } = provider;
      return {
        ...stable,
        ...(provider.catalogDigest === undefined ? { slashCommands, skills } : {}),
        ...(usageLimits === undefined
          ? {}
          : { usageLimits: { ...usageLimits, checkedAt: undefined } }),
        ...(versionAdvisory === undefined
          ? {}
          : { versionAdvisory: { ...versionAdvisory, checkedAt: undefined } }),
      };
    }),
  });
}

/** Refresh the volatile fields that stock sends with a matching digest. */
export function expandSnapshotUnchangedConfig(
  cachedConfig: ServerConfig,
  event: ServerConfigStreamSnapshotUnchangedEvent,
): ServerConfig {
  const {
    serverTime: _serverTime,
    lastEventLoopStall: _stall,
    environmentThemes: _themes,
    usageLimitSources: _sources,
    hostPressure: _pressure,
    ...base
  } = cachedConfig;
  const { providerCheckStamps, serverTime, lastEventLoopStall } = event;
  const stamps = new Map(providerCheckStamps?.map((stamp) => [stamp.instanceId, stamp]));
  return {
    ...base,
    providers:
      stamps.size === 0
        ? base.providers
        : base.providers.map((provider) => {
            const stamp = stamps.get(provider.instanceId);
            if (stamp === undefined) return provider;
            const { checkedAt, usageLimitsCheckedAt, versionAdvisoryCheckedAt } = stamp;
            return {
              ...provider,
              ...(checkedAt === undefined ? {} : { checkedAt }),
              ...(usageLimitsCheckedAt === undefined || provider.usageLimits === undefined
                ? {}
                : { usageLimits: { ...provider.usageLimits, checkedAt: usageLimitsCheckedAt } }),
              ...(versionAdvisoryCheckedAt === undefined || provider.versionAdvisory === undefined
                ? {}
                : {
                    versionAdvisory: {
                      ...provider.versionAdvisory,
                      checkedAt: versionAdvisoryCheckedAt,
                    },
                  }),
            };
          }),
    ...(serverTime === undefined ? {} : { serverTime }),
    ...(lastEventLoopStall === undefined ? {} : { lastEventLoopStall }),
  };
}
