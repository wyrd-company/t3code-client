import * as NodeFSP from "node:fs/promises";
import * as NodePath from "node:path";
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vite-plus/test";
import { homeWidgetId } from "../../src/index.ts";
import { hasLiveServer, refusal } from "./liveClient.ts";
import { startScratchServer, withScopes } from "./peerServer.ts";

const id = homeWidgetId("sample-widget");
const at = "2026-01-02T03:04:05.000Z";
const elements = [
  { type: "list", toggleable: true, items: [{ text: "Sample", done: false }] },
  { type: "counter", label: "Total", value: 0 },
];

/** Seed a stock widget record while the test owns the stopped server. */
async function seedWidget(home: string): Promise<void> {
  const entries = await NodeFSP.readdir(home, { recursive: true, withFileTypes: true });
  const file = entries.find((entry) => entry.isFile() && entry.name === "statev2.sqlite");
  if (!file) throw new Error("The live server's state database is missing.");
  const database = new DatabaseSync(NodePath.join(file.parentPath, file.name));
  try {
    database
      .prepare(
        "INSERT INTO home_widgets (widget_id, title, elements_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?)",
      )
      .run(id, "Sample widget", JSON.stringify(elements), at, at);
  } finally {
    database.close();
  }
}

describe.skipIf(!hasLiveServer)("stock 0.1.17 Home Screen widgets", () => {
  it("streams the initial, edited and deleted state of a widget", async () => {
    const server = await startScratchServer("t3-widgets-");
    try {
      await server.restart(seedWidget);
      const { client } = server;
      await withScopes(server, ["orchestration:read"], async (reader) => {
        const updates = reader.rpc.stream(
          "homeWidgets.subscribe",
          {},
          {
            signal: AbortSignal.timeout(15_000),
          },
        );
        const stream = updates[Symbol.asyncIterator]();
        try {
          await expect(stream.next()).resolves.toMatchObject({
            value: { kind: "item", value: { widgets: [{ id, elements, updatedAt: at }] } },
            done: false,
          });
          const check = { element: 0, item: 0, text: "Sample", done: true };
          const patch = {
            id,
            items: [check],
            counters: [{ element: 1, label: "Total", value: -1 }],
          };
          for (const [method, input] of [
            ["homeWidgets.applyEdits", patch],
            ["homeWidgets.delete", { id }],
          ] as const) {
            await expect(reader.rpc.callRaw(method, input)).rejects.toMatchObject({
              tag: "EnvironmentAuthorizationError",
            });
          }
          const stale = { id, items: [{ ...check, text: "Old label" }], counters: [] };
          await expect(client.rpc.call("homeWidgets.applyEdits", stale)).resolves.toEqual({
            applied: 0,
          });
          const edited = await client.rpc.call("homeWidgets.applyEdits", patch);
          expect(edited).toEqual({ applied: 2, updatedAt: expect.any(String) });
          expect(edited.updatedAt).not.toBe(at);
          await expect(stream.next()).resolves.toMatchObject({
            value: {
              kind: "item",
              value: {
                widgets: [
                  {
                    id,
                    updatedAt: edited.updatedAt,
                    elements: [
                      { type: "list", items: [{ done: true }] },
                      { type: "counter", value: -1 },
                    ],
                  },
                ],
              },
            },
          });
          await expect(client.rpc.call("homeWidgets.delete", { id })).resolves.toEqual({ id });
          await expect(stream.next()).resolves.toMatchObject({
            value: { kind: "item", value: { widgets: [] } },
          });
          expect(await refusal(client.rpc.call("homeWidgets.delete", { id }))).toMatchObject({
            _tag: "HomeWidgetError",
            widgetId: id,
          });
        } finally {
          await stream.return?.();
        }
      });
    } finally {
      await server.stop();
    }
  });
});
