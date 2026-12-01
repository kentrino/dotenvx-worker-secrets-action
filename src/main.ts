import { readFile } from "node:fs/promises";
import { basename, dirname, resolve } from "node:path";
import * as core from "./github-actions-core/index.ts";
import {
  DecryptError,
  decryptEnv,
  isDotenvPublicKey,
  isEncrypted,
  parseEnv,
} from "@kentrino/dotenvx-lite";
import { type CloudflareAuth, putWorkerSecrets } from "./cloudflare.ts";
import { findWranglerConfig, readWranglerConfig, resolveWorkerTarget } from "./wrangler-config.ts";

export async function run(): Promise<void> {
  try {
    const workingDirectory = resolve(core.getInput("working_directory") || ".");
    const configPath = resolve(
      workingDirectory,
      core.getInput("wrangler_config") || findWranglerConfig(workingDirectory),
    );
    const environment = core.getInput("environment") || undefined;
    const target = resolveWorkerTarget(await readWranglerConfig(configPath), environment);
    // Same order as wrangler: the input overrides, then config account_id, then the env var.
    const accountId =
      core.getInput("cloudflare_account_id") ||
      target.accountId ||
      process.env.CLOUDFLARE_ACCOUNT_ID;
    if (!accountId) {
      throw new Error(
        "Set account_id in wrangler config, cloudflare_account_id, or CLOUDFLARE_ACCOUNT_ID",
      );
    }

    const envFile = core.getInput("env_file")
      ? resolve(workingDirectory, core.getInput("env_file"))
      : resolve(dirname(configPath), environment ? `.env.${environment}` : ".env");
    const { encrypted, plain } = splitEncrypted(parseEnv(await readFile(envFile, "utf8")));
    const secrets = Object.keys(encrypted).length
      ? decryptSecrets(envFile, encrypted, resolvePrivateKey(envFile))
      : {};
    for (const value of Object.values(secrets)) core.setSecret(value);

    const names = Object.keys(secrets);
    core.info(`Worker: ${target.name} (account ${accountId})`);
    core.info(`Env file: ${envFile}`);
    core.info(`Secrets: ${names.join(", ") || "(none)"}`);
    if (plain.length) core.info(`Skipped unencrypted keys: ${plain.join(", ")}`);

    if (core.getBooleanInput("dry_run")) {
      core.info("Dry run: skipped updating secrets");
    } else {
      const auth = resolveAuth();
      if (names.length) {
        await putWorkerSecrets({ auth, accountId, workerName: target.name, secrets });
        core.info(`Updated ${names.length} secret(s) on ${target.name}`);
      }
    }

    // Set outputs only after the update succeeds, so a failed run exposes none.
    core.setOutput("worker_name", target.name);
    core.setOutput("secret_names", names.join(","));
  } catch (error) {
    core.setFailed(error instanceof Error ? error.message : String(error));
  }
}

function splitEncrypted(parsed: Record<string, string>): {
  encrypted: Record<string, string>;
  plain: string[];
} {
  // A null prototype keeps a key such as __proto__ an ordinary entry.
  const encrypted: Record<string, string> = Object.create(null);
  const plain: string[] = [];
  for (const [key, value] of Object.entries(parsed)) {
    if (isEncrypted(value)) encrypted[key] = value;
    else if (!isDotenvPublicKey(key)) plain.push(key);
  }
  return { encrypted, plain };
}

function decryptSecrets(
  envFile: string,
  encrypted: Record<string, string>,
  privateKey: string,
): Record<string, string> {
  try {
    return decryptEnv(encrypted, privateKey);
  } catch (error) {
    if (error instanceof DecryptError) {
      throw new Error(
        `Could not decrypt ${envFile} with ${privateKeyName(envFile)}: ${error.message}`,
        { cause: error },
      );
    }
    throw error;
  }
}

function resolvePrivateKey(envFile: string): string {
  const keyName = privateKeyName(envFile);
  const privateKey = core.getInput("private_key") || process.env[keyName];
  if (!privateKey) throw new Error(`Set private_key or ${keyName}`);
  core.setSecret(privateKey);
  return privateKey;
}

export function privateKeyName(envFile: string): string {
  const suffix = /^\.env\.(.+)$/.exec(basename(envFile))?.[1];
  return suffix
    ? `DOTENV_PRIVATE_KEY_${suffix.replace(/[^A-Za-z0-9]/g, "_").toUpperCase()}`
    : "DOTENV_PRIVATE_KEY";
}

function resolveAuth(): CloudflareAuth {
  const token = core.getInput("cloudflare_api_token") || process.env.CLOUDFLARE_API_TOKEN;
  if (token) {
    core.setSecret(token);
    core.info("Auth: API token");
    return { type: "token", token };
  }

  // Same environment variables as wrangler.
  const key = core.getInput("cloudflare_global_api_key") || process.env.CLOUDFLARE_API_KEY;
  const email = core.getInput("cloudflare_email") || process.env.CLOUDFLARE_EMAIL;
  if (key) {
    if (!email) throw new Error("Set cloudflare_email or CLOUDFLARE_EMAIL with a Global API Key");
    core.setSecret(key);
    core.info("Auth: Global API Key");
    return { type: "global-key", key, email };
  }
  throw new Error(
    "Set cloudflare_api_token (CLOUDFLARE_API_TOKEN), or cloudflare_global_api_key (CLOUDFLARE_API_KEY) with cloudflare_email (CLOUDFLARE_EMAIL)",
  );
}
