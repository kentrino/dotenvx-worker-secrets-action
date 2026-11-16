import { afterEach, describe, expect, it, vi } from "vite-plus/test";

const info = vi.hoisted(() => vi.fn());
const setFailed = vi.hoisted(() => vi.fn());

vi.mock("@actions/core", () => ({
  info,
  setFailed,
}));

import { run } from "../src/main.ts";

describe("run", () => {
  afterEach(() => {
    info.mockClear();
    setFailed.mockClear();
  });

  it("does not fail the action", async () => {
    await run();

    expect(info).toHaveBeenCalledWith("cloudflare-worker-dotenvx-action");
    expect(setFailed).not.toHaveBeenCalled();
  });
});
