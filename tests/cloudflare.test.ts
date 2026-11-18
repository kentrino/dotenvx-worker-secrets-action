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
