import { appendFileSync, readFileSync } from "node:fs";
import { createInterface } from "node:readline";

if (process.argv.includes("--version")) {
  console.log("codex-cli 0.160.0");
} else {
  const lines = createInterface({ input: process.stdin });
  for await (const line of lines) {
    const { id, method } = JSON.parse(line);
    if (id === undefined) continue;
    appendFileSync(process.env.SAMPLE_QUOTA_LOG, `${method}\n`);
    let result;
    switch (method) {
      case "initialize":
        result = {
          userAgent: "codex-cli/0.160.0",
          codexHome: process.env.CODEX_HOME,
          platformFamily: "unix",
          platformOs: process.platform,
        };
        break;
      case "account/read":
        result = {
          account: { type: "chatgpt", email: "sample@example.invalid", planType: "pro" },
          requiresOpenaiAuth: true,
        };
        break;
      case "config/read":
        result = { config: {}, origins: {} };
        break;
      case "model/list":
      case "skills/list":
        result = { data: [] };
        break;
      case "account/rateLimits/read":
        result = {
          rateLimits: {
            primary: {
              usedPercent: Number(readFileSync(process.env.SAMPLE_QUOTA_VALUE, "utf8")),
              windowDurationMins: 300,
            },
          },
        };
        break;
    }
    console.log(
      JSON.stringify({
        id,
        ...(result === undefined
          ? { error: { code: -32601, message: "Unsupported sample method" } }
          : { result }),
      }),
    );
  }
}
