import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

const inputs = vi.hoisted(() => new Map<string, string>());
const core = vi.hoisted(() => ({
  getInput: vi.fn((name: string) => inputs.get(name) ?? ""),
  getBooleanInput: vi.fn((name: string) => inputs.get(name) === "true"),
  info: vi.fn(),
  setFailed: vi.fn(),
  setOutput: vi.fn(),
  setSecret: vi.fn(),
}));

vi.mock("../src/github-actions-core/index.ts", () => core);

import { privateKeyName, run } from "../src/main.ts";

const FIXTURE_DIR = resolve(import.meta.dirname, "fixtures/worker");
const PRIVATE_KEY = "72ea61c1cf5d8bf0b87b89167af90e945da0bab45445ab8032a94d2ff5f61e3f";

describe("run", () => {
  let fetch: ReturnType<typeof vi.fn<typeof globalThis.fetch>>;

  beforeEach(() => {
    inputs.set("wrangler_config", resolve(FIXTURE_DIR, "wrangler.jsonc"));
    inputs.set("environment", "prd");
    inputs.set("private_key", PRIVATE_KEY);
    inputs.set("cloudflare_api_token", "token");
    fetch = vi.fn<typeof globalThis.fetch>(async () => new Response("{}"));
    vi.stubGlobal("fetch", fetch);
  });

  afterEach(() => {
    inputs.clear();
    vi.clearAllMocks();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  function sentSecrets() {
    return fetch.mock.calls.map(([url, init]) => ({
      url,
      body: JSON.parse(init?.body as string) as unknown,
    }));
  }

  it("puts decrypted values as secrets on the environment's Worker in one request", async () => {
    await run();

    expect(core.setFailed).not.toHaveBeenCalled();
    const url =
      "https://api.cloudflare.com/client/v4/accounts/fixture-account/workers/scripts/fixture-worker-production/secrets-bulk";
    expect(sentSecrets()).toEqual([
      {
        url,
        body: {
          secrets: {
            API_SECRET: { name: "API_SECRET", text: "super-secret", type: "secret_text" },
            PLAIN_VALUE: { name: "PLAIN_VALUE", text: "hello", type: "secret_text" },
          },
        },
      },
    ]);
    expect(core.setSecret).toHaveBeenCalledWith("super-secret");
    expect(core.setOutput).toHaveBeenCalledWith("worker_name", "fixture-worker-production");
    expect(core.setOutput).toHaveBeenCalledWith("secret_names", "API_SECRET,PLAIN_VALUE");
  });

  it("skips unencrypted keys without masking them", async () => {
    await run();

    expect(core.setSecret).not.toHaveBeenCalledWith("info");
    expect(core.info).toHaveBeenCalledWith("Skipped unencrypted keys: LOG_LEVEL");
  });

  it("skips the private key and the API when nothing is encrypted", async () => {
    inputs.set("env_file", resolve(FIXTURE_DIR, ".env.plain"));
    inputs.delete("private_key");
    vi.stubEnv("DOTENV_PRIVATE_KEY_PLAIN", "");

    await run();

    expect(core.setFailed).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
    expect(core.setOutput).toHaveBeenCalledWith("secret_names", "");
  });

  it("reads the private key and API token from environment variables", async () => {
    inputs.delete("private_key");
    inputs.delete("cloudflare_api_token");
    vi.stubEnv("DOTENV_PRIVATE_KEY_PRD", PRIVATE_KEY);
    vi.stubEnv("CLOUDFLARE_API_TOKEN", "env-token");

    await run();

    expect(core.setFailed).not.toHaveBeenCalled();
    expect(fetch.mock.calls[0]?.[1]?.headers).toMatchObject({ Authorization: "Bearer env-token" });
    expect(core.info).toHaveBeenCalledWith("Auth: API token");
  });

  it("uses a Global API Key from wrangler's environment variables", async () => {
    inputs.delete("cloudflare_api_token");
    vi.stubEnv("CLOUDFLARE_API_TOKEN", "");
    vi.stubEnv("CLOUDFLARE_API_KEY", "global-key");
    vi.stubEnv("CLOUDFLARE_EMAIL", "me@example.com");

    await run();

    expect(core.setFailed).not.toHaveBeenCalled();
    expect(fetch.mock.calls[0]?.[1]?.headers).toMatchObject({
      "X-Auth-Key": "global-key",
      "X-Auth-Email": "me@example.com",
    });
    expect(core.setSecret).toHaveBeenCalledWith("global-key");
    expect(core.info).toHaveBeenCalledWith("Auth: Global API Key");
  });

  it("fails when a Global API Key has no email", async () => {
    inputs.delete("cloudflare_api_token");
    inputs.set("cloudflare_global_api_key", "global-key");
    vi.stubEnv("CLOUDFLARE_API_TOKEN", "");
    vi.stubEnv("CLOUDFLARE_EMAIL", "");

    await run();

    expect(core.setFailed).toHaveBeenCalledWith(
      "Set cloudflare_email or CLOUDFLARE_EMAIL with a Global API Key",
    );
    expect(fetch).not.toHaveBeenCalled();
  });

  it("resolves explicit paths against working_directory", async () => {
    inputs.set("working_directory", FIXTURE_DIR);
    inputs.set("wrangler_config", "wrangler.jsonc");
    inputs.set("env_file", ".env.prd");

    await run();

    expect(core.setFailed).not.toHaveBeenCalled();
    expect(core.info).toHaveBeenCalledWith(`Env file: ${resolve(FIXTURE_DIR, ".env.prd")}`);
  });

  it("finds the wrangler config in working_directory", async () => {
    inputs.set("working_directory", FIXTURE_DIR);
    inputs.delete("wrangler_config");

    await run();

    expect(core.setFailed).not.toHaveBeenCalled();
    expect(core.setOutput).toHaveBeenCalledWith("worker_name", "fixture-worker-production");
  });

  it("lets cloudflare_account_id override the wrangler config", async () => {
    inputs.set("cloudflare_account_id", "override-account");

    await run();

    expect(fetch.mock.calls[0]?.[0] as string).toContain("/accounts/override-account/");
  });

  it("prefers account_id in the wrangler config over CLOUDFLARE_ACCOUNT_ID", async () => {
    vi.stubEnv("CLOUDFLARE_ACCOUNT_ID", "env-account");

    await run();

    expect(core.setFailed).not.toHaveBeenCalled();
    expect(fetch.mock.calls[0]?.[0] as string).toContain("/accounts/fixture-account/");
  });

  it("uses CLOUDFLARE_ACCOUNT_ID when the wrangler config has no account_id", async () => {
    const configPath = join(await mkdtemp(join(tmpdir(), "account-id-")), "wrangler.jsonc");
    await writeFile(
      configPath,
      JSON.stringify({
        name: "fixture-worker",
        env: { prd: { name: "fixture-worker-production" } },
      }),
    );
    inputs.set("wrangler_config", configPath);
    inputs.set("env_file", resolve(FIXTURE_DIR, ".env.prd"));
    vi.stubEnv("CLOUDFLARE_ACCOUNT_ID", "env-account");

    await run();

    expect(core.setFailed).not.toHaveBeenCalled();
    expect(fetch.mock.calls[0]?.[0] as string).toContain("/accounts/env-account/");
  });

  it("skips the API in dry run", async () => {
    inputs.set("dry_run", "true");
    inputs.delete("cloudflare_api_token");

    await run();

    expect(core.setFailed).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
    expect(core.setOutput).toHaveBeenCalledWith("secret_names", "API_SECRET,PLAIN_VALUE");
  });

  it("sets no outputs when the update fails", async () => {
    fetch.mockResolvedValue(new Response("{}", { status: 400 }));

    await run();

    expect(core.setFailed).toHaveBeenCalled();
    expect(core.setOutput).not.toHaveBeenCalled();
  });

  it("fails without credentials", async () => {
    inputs.delete("cloudflare_api_token");
    vi.stubEnv("CLOUDFLARE_API_TOKEN", "");
    vi.stubEnv("CLOUDFLARE_API_KEY", "");

    await run();

    expect(core.setFailed).toHaveBeenCalledWith(expect.stringMatching(/^Set cloudflare_api_token/));
    expect(fetch).not.toHaveBeenCalled();
  });

  it("fails without a private key", async () => {
    inputs.delete("private_key");
    vi.stubEnv("DOTENV_PRIVATE_KEY_PRD", "");

    await run();

    expect(core.setFailed).toHaveBeenCalledWith("Set private_key or DOTENV_PRIVATE_KEY_PRD");
  });

  it("names the env file and private key when decryption fails", async () => {
    const privateKey = "11".repeat(32);
    inputs.set("private_key", privateKey);

    await run();

    const envFile = resolve(FIXTURE_DIR, ".env.prd");
    expect(core.setFailed).toHaveBeenCalledWith(
      `Could not decrypt ${envFile} with DOTENV_PRIVATE_KEY_PRD: [WRONG_PRIVATE_KEY] could not decrypt using private key`,
    );
    expect(String(core.setFailed.mock.calls[0]?.[0])).not.toContain(privateKey);
    expect(core.setOutput).not.toHaveBeenCalled();
  });
});

describe("privateKeyName", () => {
  it.each([
    [".env", "DOTENV_PRIVATE_KEY"],
    ["apps/api/.env.prd", "DOTENV_PRIVATE_KEY_PRD"],
    [".env.ci-local", "DOTENV_PRIVATE_KEY_CI_LOCAL"],
  ])("%s -> %s", (envFile, expected) => {
    expect(privateKeyName(envFile)).toBe(expected);
  });
});
