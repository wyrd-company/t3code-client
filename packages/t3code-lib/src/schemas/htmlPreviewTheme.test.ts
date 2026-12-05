import { expect, it } from "vite-plus/test";
import { rpcMethods } from "../rpc/registry.ts";

it("validates the HTML preview theme and its readiness item", () => {
  const spec = rpcMethods.subscribeHtmlPreviewTheme;
  const input = {
    threadId: "thread-1",
    theme: { appearance: "dark", colors: { "--base": "oklch(0.5 0.1 35)" } },
  };
  expect(spec.payload.parse(input)).toEqual(input);
  for (const colors of [
    { base: "#fff" },
    { "--base": "url(https://sample.invalid)" },
    Object.fromEntries(Array.from({ length: 49 }, (_, index) => [`--sample-${index}`, "#fff"])),
  ]) {
    expect(spec.payload.safeParse({ ...input, theme: { ...input.theme, colors } }).success).toBe(
      false,
    );
  }
  expect(spec.success.parse(true)).toBe(true);
  expect(spec.success.safeParse(false).success).toBe(false);
});
