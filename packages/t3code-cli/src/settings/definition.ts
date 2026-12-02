// ---
// relationships:
//   implements: configuration
// ---
import * as NodeFS from "node:fs";
import { z } from "zod";

interface Field {
  type: "object" | "string";
  properties?: Record<string, Field>;
  writeOnly?: boolean;
  "x-env-aliases"?: string[];
}

// The build copies the specification into the installed package.
const schemaPath = import.meta.url.endsWith(".ts")
  ? "../../../../docs/specifications/configuration.schema.v1.json"
  : "../../configurationSchema.json";
const definition = JSON.parse(NodeFS.readFileSync(new URL(schemaPath, import.meta.url), "utf8"));
export const settingsSchema = z.fromJSONSchema(definition);

export const settingsFields = fields(definition as Field);
function fields(
  field: Field,
  parent: string[] = [],
): {
  path: string[];
  env: string;
  flag: string | undefined;
  aliases: string[];
}[] {
  if (field.type === "object") {
    return Object.entries(field.properties ?? {}).flatMap(([key, child]) =>
      fields(child, [...parent, key]),
    );
  }
  const name = parent.join("-");
  return [
    {
      path: parent,
      env: `T3C_${name.toUpperCase().replaceAll("-", "_")}`,
      flag: field.writeOnly
        ? undefined
        : name.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase()),
      aliases: field["x-env-aliases"] ?? [],
    },
  ];
}
