// ---
// relationships:
//   implements: command-line
// ---
import type { T3Client } from "@wyrd-company/t3code-lib";
import type { InvocationHandler } from "../../main.ts";
import { followSignals } from "../signals.ts";

async function readPressure(client: T3Client, signal: AbortSignal) {
  const environment = await client.server.environment(signal);
  if (environment.capabilities.hostPressure !== true) return null;

  for await (const event of client.server.watchConfig({
    hostPressure: true,
    omitKeybindings: true,
    signal,
  })) {
    if (!("type" in event)) {
      if ("kind" in event) throw event.error;
      continue;
    }
    if (event.type === "hostPressureUpdated") return event.payload;
    if (event.type === "snapshot" && event.config.hostPressure !== undefined)
      return event.config.hostPressure;
  }
  return null;
}

export const serverPressure: InvocationHandler = async (_, _command, invocation) => {
  const scope = followSignals(invocation.output);
  try {
    const client = await scope.until(invocation.client());
    const pressure = await scope.until(readPressure(client, scope.signal));
    const data =
      pressure === null
        ? null
        : { memory: pressure.memory, cpu: pressure.cpu, io: pressure.io, disk: pressure.disk };
    const text =
      data === null
        ? "Host pressure is unavailable on the selected server."
        : Object.entries(data)
            .map(([resource, level]) => `${resource}\t${level}`)
            .join("\n");
    invocation.output.finish({ data, exitCode: 0 }, text);
  } finally {
    scope.close();
  }
};
