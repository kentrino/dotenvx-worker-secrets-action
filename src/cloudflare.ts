const API_BASE_URL = "https://api.cloudflare.com/client/v4";
const MAX_ATTEMPTS = 3;
const RETRY_BASE_DELAY_MS = 1000;

export type CloudflareAuth =
  | { type: "token"; token: string }
  | { type: "global-key"; key: string; email: string };

export interface PutSecretRequest {
  auth: CloudflareAuth;
  accountId: string;
  workerName: string;
  name: string;
  text: string;
}

interface CloudflareResponse {
  errors?: { code?: number; message?: string }[];
}

export async function putWorkerSecret(request: PutSecretRequest): Promise<void> {
  const { auth, accountId, workerName, name, text } = request;
  const url = `${API_BASE_URL}/accounts/${encodeURIComponent(accountId)}/workers/scripts/${encodeURIComponent(workerName)}/secrets`;
  const init: RequestInit = {
    method: "PUT",
    headers: { ...authHeaders(auth), "Content-Type": "application/json" },
    body: JSON.stringify({ name, text, type: "secret_text" }),
  };

  for (let attempt = 1; ; attempt++) {
    const response = await fetch(url, init);
    if (response.ok) return;
    if (attempt < MAX_ATTEMPTS && isRetryable(response.status)) {
      await sleep(RETRY_BASE_DELAY_MS * 2 ** (attempt - 1));
      continue;
    }
    throw new Error(
      `Failed to put secret ${name} on ${workerName}: ${response.status} ${await describeErrors(response)}`,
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
