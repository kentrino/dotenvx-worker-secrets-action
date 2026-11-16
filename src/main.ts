import * as core from "@actions/core";

export async function run(): Promise<void> {
  try {
    core.info("cloudflare-worker-dotenvx-action");
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    core.setFailed(message);
  }
}
