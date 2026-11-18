# cloudflare-worker-dotenvx-action

GitHub Action that decrypts a dotenvx env file and stores each encrypted value as a Cloudflare Worker secret. The target Worker comes from the wrangler config.

```yaml
- uses: actions/checkout@v5
- uses: kentrino/cloudflare-worker-dotenvx-action@v0
  with:
    wrangler_config: apps/api/wrangler.jsonc
    environment: prd
    private_key: ${{ secrets.DOTENV_PRIVATE_KEY_PRD }}
    cloudflare_api_token: ${{ secrets.CLOUDFLARE_API_TOKEN }}
```

## Inputs

| Input                       | Default                                                                                 |
| --------------------------- | --------------------------------------------------------------------------------------- |
| `working_directory`         | `.`                                                                                     |
| `wrangler_config`           | `wrangler.json`, `wrangler.jsonc`, or `wrangler.toml` in `working_directory`            |
| `environment`               | unset (use the top-level Worker)                                                        |
| `env_file`                  | `.env.<environment>` next to the wrangler config, or `.env` when `environment` is unset |
| `private_key`               | `DOTENV_PRIVATE_KEY_<SUFFIX>` derived from the env file name                            |
| `cloudflare_api_token`      | `CLOUDFLARE_API_TOKEN`                                                                  |
| `cloudflare_global_api_key` | `CLOUDFLARE_API_KEY`                                                                    |
| `cloudflare_email`          | `CLOUDFLARE_EMAIL`                                                                      |
| `cloudflare_account_id`     | `CLOUDFLARE_ACCOUNT_ID`, then `account_id` in the wrangler config                       |
| `dry_run`                   | `false`                                                                                 |

Explicit `wrangler_config` and `env_file` paths resolve against `working_directory`. When `env_file` is omitted, it is looked up next to the wrangler config instead.

## How `environment` resolves

One `environment` value picks the Worker, the env file, and the private key. Each can be overridden separately.

| Resolved value | Rule                                                                         | `environment: prd`          | Override        |
| -------------- | ---------------------------------------------------------------------------- | --------------------------- | --------------- |
| Worker name    | `env.<environment>.name`, else `<name>-<environment>`                        | `env.prd.name` or `api-prd` | wrangler config |
| Env file       | `.env.<environment>` next to the wrangler config                             | `.env.prd`                  | `env_file`      |
| Private key    | `DOTENV_PRIVATE_KEY_<SUFFIX>`, where `<SUFFIX>` comes from the env file name | `DOTENV_PRIVATE_KEY_PRD`    | `private_key`   |

The Worker name follows the same rules as wrangler, and the action fails when `env.<environment>` is missing from the config. The private key name follows the env file, not `environment`. With `environment: production` and `env_file: .env.prd`, the action reads `DOTENV_PRIVATE_KEY_PRD`.

## Secrets

Only values encrypted with dotenvx (`encrypted:...`) become Worker secrets. Plain values such as `LOG_LEVEL=info` are skipped and their key names are logged. Keep non-secret settings in `vars` in the wrangler config.

All secrets go to Cloudflare in one bulk request, which deploys a single new Worker version. The update only creates and overwrites secrets. A key removed from the env file stays on the Worker until you delete it with `wrangler secret delete` or in the dashboard.

A Worker that has never been deployed cannot receive secrets, so run this action after `wrangler deploy`.

Authentication prefers an API token with the Workers Scripts Write permission. Without a token, it uses a Global API Key together with the account email. The environment variables match wrangler (`CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_API_KEY`, `CLOUDFLARE_EMAIL`), and the log shows which method was used.

Outputs are `worker_name` and `secret_names`, a comma-separated list of the secret names. They are set only after the update succeeds or the dry run finishes.

## Dry run

`dry_run: true` resolves the Worker and decrypts the env file without calling Cloudflare. It does not need or check Cloudflare credentials (API token or Global API Key), so pull request CI can check the wrangler config and the private key without production credentials.

## Cloudflare Vite plugin

The Vite plugin writes a resolved `wrangler.json` into the build output, with the environment already applied. Point `wrangler_config` at that file and leave `environment` unset. The env file is then no longer next to the config, so set `env_file` explicitly. The private key name comes from it (`DOTENV_PRIVATE_KEY_PRD` below).

```yaml
- uses: kentrino/cloudflare-worker-dotenvx-action@v0
  with:
    working_directory: apps/web
    wrangler_config: dist/server/wrangler.json
    env_file: .env.prd
    private_key: ${{ secrets.DOTENV_PRIVATE_KEY_PRD }}
    cloudflare_api_token: ${{ secrets.CLOUDFLARE_API_TOKEN }}
```

## Development

Node.js 24. The package manager is pnpm 11.20.0.

```sh
pnpm install
vp run ready
```

`ready` runs check, knip, test, and build in that order. The action entry point is `dist/index.js`, and that build output is committed.
