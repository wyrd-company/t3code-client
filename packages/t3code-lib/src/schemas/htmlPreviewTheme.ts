// ---
// relationships:
//   implements: library
// ---
import { z } from "zod";
import { ThreadId } from "./common.ts";

const HtmlPreviewColor = z
  .string()
  .max(96)
  .regex(
    /^(?:#[\da-f]{3,8}|[a-z]+|(?:rgba?|hsla?|oklch|oklab|lch|lab|hwb|color)\([a-z\d.,%+ /-]+\))$/i,
  );

export const HtmlPreviewTheme = z.looseObject({
  appearance: z.enum(["dark", "light"]),
  colors: z
    .record(z.string().regex(/^--[a-z0-9-]{1,40}$/), HtmlPreviewColor)
    .refine((colors) => Object.keys(colors).length <= 48, "Expected at most 48 colors"),
});
export type HtmlPreviewTheme = z.infer<typeof HtmlPreviewTheme>;

export const SubscribeHtmlPreviewThemeInput = z.looseObject({
  threadId: ThreadId,
  theme: HtmlPreviewTheme,
});
export type SubscribeHtmlPreviewThemeInput = z.input<typeof SubscribeHtmlPreviewThemeInput>;
