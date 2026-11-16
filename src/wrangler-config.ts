import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { extname, join } from "node:path";
import { type ParseError, parse as parseJsonc, printParseErrorCode } from "jsonc-parser";
import { parse as parseToml } from "smol-toml";

const CONFIG_FILE_NAMES = ["wrangler.json", "wrangler.jsonc", "wrangler.toml"] as const;

export interface WorkerTarget {
  name: string;
  accountId: string | undefined;
}

interface WorkerFields {
  name?: unknown;
  account_id?: unknown;
}

interface WranglerConfig extends WorkerFields {
  env?: Record<string, WorkerFields | undefined>;
}

export function findWranglerConfig(directory: string): string {
  for (const fileName of CONFIG_FILE_NAMES) {
    const path = join(directory, fileName);
    if (existsSync(path)) return path;
  }
  throw new Error(`No ${CONFIG_FILE_NAMES.join(", ")} found in ${directory}`);
}

export async function readWranglerConfig(path: string): Promise<WranglerConfig> {
  const source = await readFile(path, "utf8");
  const parsed = extname(path) === ".toml" ? parseToml(source) : parseJsoncObject(source, path);
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new Error(`${path} must contain an object`);
  }
  return parsed as WranglerConfig;
}

function parseJsoncObject(source: string, path: string): unknown {
  const errors: ParseError[] = [];
  const parsed: unknown = parseJsonc(source, errors, { allowTrailingComma: true });
  const [error] = errors;
  if (error) {
    throw new Error(
      `Failed to parse ${path}: ${printParseErrorCode(error.error)} at offset ${error.offset}`,
    );
  }
  return parsed;
}

export function resolveWorkerTarget(
  config: WranglerConfig,
  environment: string | undefined,
): WorkerTarget {
  const name = optionalString(config.name, "name");
  if (!name) throw new Error("wrangler config must define name");
  const accountId = optionalString(config.account_id, "account_id");
  if (!environment) return { name, accountId };

  const envConfig = config.env?.[environment];
  if (!envConfig) throw new Error(`wrangler config has no env.${environment}`);
  return {
    name: optionalString(envConfig.name, `env.${environment}.name`) ?? `${name}-${environment}`,
    accountId: optionalString(envConfig.account_id, `env.${environment}.account_id`) ?? accountId,
  };
}

function optionalString(value: unknown, field: string): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "string" || value === "") {
    throw new Error(`wrangler config ${field} must be a non-empty string`);
  }
  return value;
}
