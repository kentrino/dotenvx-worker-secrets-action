import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { putWorkerSecrets } from "../src/cloudflare.ts";

const request = {
  accountId: "account",
  workerName: "api",
  secrets: { API_SECRET: "value", OTHER: "other" },
};

function stubFetch(...responses: Response[]) {
  const fetch = vi.fn<typeof globalThis.fetch>();
  for (const response of responses) fetch.mockResolvedValueOnce(response);
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

describe("putWorkerSecrets", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("puts all secrets in one bulk request with an API token", async () => {
    const fetch = stubFetch(new Response("{}"));

    await putWorkerSecrets({ ...request, auth: { type: "token", token: "token" } });

    expect(fetch).toHaveBeenCalledWith(
      "https://api.cloudflare.com/client/v4/accounts/account/workers/scripts/api/secrets-bulk",
      {
        method: "PATCH",
        headers: { Authorization: "Bearer token", "Content-Type": "application/json" },
        body: JSON.stringify({
          secrets: {
            API_SECRET: { name: "API_SECRET", text: "value", type: "secret_text" },
            OTHER: { name: "OTHER", text: "other", type: "secret_text" },
          },
        }),
        signal: expect.any(AbortSignal),
      },
    );
  });

  it("puts secrets with a Global API Key", async () => {
    const fetch = stubFetch(new Response("{}"));

    await putWorkerSecrets({
      ...request,
      auth: { type: "global-key", key: "key", email: "me@example.com" },
    });

    expect(fetch.mock.calls[0]?.[1]?.headers).toEqual({
      "X-Auth-Key": "key",
      "X-Auth-Email": "me@example.com",
      "Content-Type": "application/json",
    });
  });

  it("retries rate limits and server errors", async () => {
    vi.useFakeTimers();
    const fetch = stubFetch(
      new Response("", { status: 429 }),
      new Response("", { status: 503 }),
      new Response("{}"),
    );

    const promise = putWorkerSecrets({ ...request, auth: { type: "token", token: "token" } });
    await vi.runAllTimersAsync();
    await promise;

    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it("retries network errors", async () => {
    vi.useFakeTimers();
    const fetch = vi.fn<typeof globalThis.fetch>();
    fetch.mockRejectedValueOnce(new TypeError("fetch failed"));
    fetch.mockRejectedValueOnce(new TypeError("fetch failed"));
    fetch.mockResolvedValueOnce(new Response("{}"));
    vi.stubGlobal("fetch", fetch);

    const promise = putWorkerSecrets({ ...request, auth: { type: "token", token: "token" } });
    await vi.runAllTimersAsync();
    await promise;

    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it("retries a request that times out", async () => {
    vi.useFakeTimers();
    // Node's AbortSignal.timeout does not use the timers Vitest fakes.
    const timeout = vi.spyOn(AbortSignal, "timeout").mockImplementation((ms) => {
      const controller = new AbortController();
      setTimeout(() => {
        controller.abort(
          new DOMException("The operation was aborted due to timeout", "TimeoutError"),
        );
      }, ms);
      return controller.signal;
    });
    const fetch = vi.fn<typeof globalThis.fetch>();
    fetch.mockImplementationOnce((_url, init) => {
      return new Promise((_resolve, reject) => {
        const signal = init?.signal;
        if (!signal) {
          reject(new Error("missing abort signal"));
          return;
        }
        if (signal.aborted) {
          reject(signal.reason);
          return;
        }
        signal.addEventListener("abort", () => reject(signal.reason), { once: true });
      });
    });
    fetch.mockResolvedValueOnce(new Response("{}"));
    vi.stubGlobal("fetch", fetch);

    const promise = putWorkerSecrets({ ...request, auth: { type: "token", token: "token" } });
    await vi.runAllTimersAsync();
    await promise;

    expect(timeout).toHaveBeenCalledWith(60_000);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("fails when network errors persist", async () => {
    vi.useFakeTimers();
    const fetch = vi.fn<typeof globalThis.fetch>(async () => {
      throw new TypeError("fetch failed");
    });
    vi.stubGlobal("fetch", fetch);

    const promise = putWorkerSecrets({ ...request, auth: { type: "token", token: "token" } });
    const assertion = expect(promise).rejects.toThrow(
      "Failed to update secrets on api: fetch failed",
    );
    await vi.runAllTimersAsync();
    await assertion;

    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it("reports Cloudflare errors without retrying client errors", async () => {
    const fetch = stubFetch(
      Response.json(
        { success: false, errors: [{ code: 10007, message: "Worker not found" }] },
        { status: 404 },
      ),
    );

    await expect(
      putWorkerSecrets({ ...request, auth: { type: "token", token: "token" } }),
    ).rejects.toThrow("Failed to update secrets on api: 404 [10007] Worker not found");
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
