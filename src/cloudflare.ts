const API_BASE_URL = "https://api.cloudflare.com/client/v4";
const MAX_ATTEMPTS = 3;
const RETRY_BASE_DELAY_MS = 1000;

export type CloudflareAuth =
  | { type: "token"; token: string }
  | { type: "global-key"; key: string; email: string };

export interface PutSecretsRequest {
  auth: CloudflareAuth;
  accountId: string;
  workerName: string;
  /** Secret values by name. Secrets missing from this map stay unchanged on the Worker. */
  secrets: Record<string, string>;
}

interface CloudflareResponse {
  errors?: { code?: number; message?: string }[];
}

/**
 * Creates or updates secrets in one request, which deploys a single new Worker version.
 * https://developers.cloudflare.com/api/resources/workers/subresources/scripts/subresources/secrets/methods/bulk_update/
 */
export async function putWorkerSecrets(request: PutSecretsRequest): Promise<void> {
  const { auth, accountId, workerName, secrets } = request;
  const url = `${API_BASE_URL}/accounts/${encodeURIComponent(accountId)}/workers/scripts/${encodeURIComponent(workerName)}/secrets-bulk`;
  const body = Object.fromEntries(
    Object.entries(secrets).map(([name, text]) => [name, { name, text, type: "secret_text" }]),
  );
  const init: RequestInit = {
    method: "PATCH",
    headers: { ...authHeaders(auth), "Content-Type": "application/json" },
    body: JSON.stringify({ secrets: body }),
  };

  for (let attempt = 1; ; attempt++) {
    const response = await fetch(url, init);
    if (response.ok) return;
    if (attempt < MAX_ATTEMPTS && isRetryable(response.status)) {
      await sleep(RETRY_BASE_DELAY_MS * 2 ** (attempt - 1));
      continue;
    }
    throw new Error(
      `Failed to update secrets on ${workerName}: ${response.status} ${await describeErrors(response)}`,
    );
  }
}

function authHeaders(auth: CloudflareAuth): Record<string, string> {
  return auth.type === "token"
    ? { Authorization: `Bearer ${auth.token}` }
    : { "X-Auth-Key": auth.key, "X-Auth-Email": auth.email };
}

function isRetryable(status: number): boolean {
  return status === 429 || status >= 500;
}

async function describeErrors(response: Response): Promise<string> {
  const body = await response.text();
  try {
    const { errors } = JSON.parse(body) as CloudflareResponse;
    if (errors?.length) {
      return errors.map(({ code, message }) => `[${code}] ${message}`).join(", ");
    }
  } catch {}
  return body;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
