// ---
// relationships:
//   implements: library-auth
// ---
import * as NodeFSP from "node:fs/promises";
import * as NodeHTTP from "node:http";
import * as NodeHTTPS from "node:https";
import * as NodeOS from "node:os";
import * as NodePath from "node:path";
import { T3PreconditionError, T3StorageError } from "../errors.ts";

const timeoutMs = 10_000;
const maxResponseBytes = 1024 * 1024;
type Operation = "read" | "write" | "clear";

/** A credential store failure safe to display, including to a CLI user. */
export class T3VaultCredentialError extends T3StorageError {
  constructor(operation: Operation, detail: string) {
    super(`OpenBao/Vault credential ${operation} failed. ${detail}`);
  }
}

/** Canonicalize an HTTPS origin and optional base path, or resolve a Unix socket path. */
export function normalizeVaultAddress(address: string, directory = process.cwd()): string {
  if (address.startsWith("unix://")) {
    const path = address.slice("unix://".length);
    if (path.trim().length > 0 && !path.includes("\0")) {
      const expanded = path.startsWith("~/")
        ? NodePath.join(NodeOS.homedir(), path.slice(2))
        : path;
      return `unix://${NodePath.resolve(directory, expanded)}`;
    }
  } else {
    try {
      const url = new URL(address);
      if (
        url.protocol === "https:" &&
        !url.username &&
        !url.password &&
        !address.includes("?") &&
        !address.includes("#")
      ) {
        return url.origin + url.pathname.replace(/\/+$/, "");
      }
    } catch {
      // URL parsing errors can contain the input.
    }
  }
  throw new T3PreconditionError(
    "Vault address must be HTTPS or unix:// followed by a socket path.",
  );
}

interface VaultRequestOptions {
  address: string;
  caFile?: string;
  token?: () => Promise<string> | string;
}

interface VaultReply {
  status: number;
  body: string;
}

export async function vaultRequest(
  options: VaultRequestOptions,
  operation: Operation,
  path: string,
  data?: unknown,
): Promise<VaultReply> {
  const socket = options.address.startsWith("unix://");
  let token: string | undefined;
  if (options.token !== undefined) {
    try {
      token = await options.token();
      if (!/^[\x21-\x7e]+$/.test(token)) throw new Error();
    } catch {
      throw new T3VaultCredentialError(operation, "Check the configured Vault token source.");
    }
  }
  let ca: Buffer | undefined;
  if (!socket && options.caFile !== undefined) {
    try {
      ca = await NodeFSP.readFile(options.caFile);
    } catch {
      throw new T3VaultCredentialError(operation, "Could not read the configured Vault CA file.");
    }
  }
  try {
    const body = data === undefined ? undefined : JSON.stringify(data);
    const requestOptions: NodeHTTPS.RequestOptions = {
      method: { read: "GET", write: "POST", clear: "DELETE" }[operation],
      agent: false,
      signal: AbortSignal.timeout(timeoutMs),
    };
    return await new Promise<VaultReply>((resolve, reject) => {
      const request = socket
        ? NodeHTTP.request({ ...requestOptions, socketPath: options.address.slice(7), path })
        : NodeHTTPS.request(options.address + path, {
            ...requestOptions,
            rejectUnauthorized: true,
            ...(ca === undefined ? {} : { ca }),
          });
      request.once("error", reject);
      request.once("response", (response) => {
        response.once("error", reject);
        // API failures are reported from status codes. Only 404 bodies need inspection.
        const status = response.statusCode ?? 0;
        if (status !== 200 && status !== 404) {
          response.destroy();
          resolve({ status, body: "" });
          return;
        }
        const chunks: Buffer[] = [];
        let bytes = 0;
        response.on("data", (chunk: Buffer) => {
          bytes += chunk.length;
          if (bytes > maxResponseBytes) response.destroy(new Error());
          else chunks.push(chunk);
        });
        response.once("end", () =>
          resolve({ status, body: Buffer.concat(chunks).toString("utf8") }),
        );
      });
      if (token !== undefined) request.setHeader("X-Vault-Token", token);
      if (body !== undefined) {
        request.setHeader("Content-Type", "application/json");
        request.setHeader("Content-Length", Buffer.byteLength(body));
      }
      request.end(body);
    });
  } catch {
    // Request options, the response and even a transport error may carry credentials.
    throw new T3VaultCredentialError(operation, "Check the Vault address, connectivity and TLS.");
  }
}
