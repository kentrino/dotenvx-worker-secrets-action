import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vite-plus/test";
import {
  findWranglerConfig,
  readWranglerConfig,
  resolveWorkerTarget,
} from "../src/wrangler-config.ts";

async function writeConfig(fileName: string, source: string): Promise<string> {
  const directory = await mkdtemp(join(tmpdir(), "wrangler-config-"));
  const path = join(directory, fileName);
  await writeFile(path, source);
  return path;
}

describe("readWranglerConfig", () => {
  it("parses jsonc with comments and trailing commas", async () => {
    const path = await writeConfig(
      "wrangler.jsonc",
      `{
        // comment
        "name": "api",
        "env": { "prd": { "name": "api-production", }, },
      }`,
    );

    expect(await readWranglerConfig(path)).toEqual({
      name: "api",
      env: { prd: { name: "api-production" } },
    });
  });

  it("parses toml", async () => {
    const path = await writeConfig(
      "wrangler.toml",
      `name = "api"
account_id = "account"

[env.dev]
account_id = "dev-account"
`,
    );

    expect(await readWranglerConfig(path)).toEqual({
      name: "api",
      account_id: "account",
      env: { dev: { account_id: "dev-account" } },
    });
  });

  it("rejects invalid jsonc", async () => {
    const path = await writeConfig("wrangler.jsonc", `{ "name": }`);

    await expect(readWranglerConfig(path)).rejects.toThrow(/Failed to parse/);
  });
});

describe("findWranglerConfig", () => {
  it("prefers wrangler.json over wrangler.jsonc and wrangler.toml", async () => {
    const path = await writeConfig("wrangler.toml", `name = "api"`);
    const directory = join(path, "..");
    await writeFile(join(directory, "wrangler.jsonc"), "{}");
    await writeFile(join(directory, "wrangler.json"), "{}");

    expect(findWranglerConfig(directory)).toBe(join(directory, "wrangler.json"));
  });

  it("fails when no config exists", async () => {
    const directory = await mkdtemp(join(tmpdir(), "wrangler-config-"));

    expect(() => findWranglerConfig(directory)).toThrow(/No wrangler.json/);
  });
});

describe("resolveWorkerTarget", () => {
  const config = {
    name: "api",
    account_id: "account",
    env: {
      dev: {},
      prd: { name: "api-production", account_id: "prd-account" },
    },
  };

  it("uses top-level fields without an environment", () => {
    expect(resolveWorkerTarget(config, undefined)).toEqual({ name: "api", accountId: "account" });
  });

  it("uses environment overrides", () => {
    expect(resolveWorkerTarget(config, "prd")).toEqual({
      name: "api-production",
      accountId: "prd-account",
    });
  });

  it("derives the name like wrangler when the environment has no name", () => {
    expect(resolveWorkerTarget(config, "dev")).toEqual({ name: "api-dev", accountId: "account" });
  });

  it("fails for an unknown environment", () => {
    expect(() => resolveWorkerTarget(config, "stg")).toThrow("wrangler config has no env.stg");
  });

  it("fails without a name", () => {
    expect(() => resolveWorkerTarget({}, undefined)).toThrow("wrangler config must define name");
  });
});
