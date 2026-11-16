# cloudflare-worker-dotenvx-action

GitHub Action that decrypts a dotenvx env file and stores each value as a Cloudflare Worker secret. The target Worker comes from the wrangler config.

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

| Input                       | Default                                                                                         |
| --------------------------- | ----------------------------------------------------------------------------------------------- |
| `wrangler_config`           | `wrangler.json`, `wrangler.jsonc`, or `wrangler.toml` in the working directory                 |
| `environment`               | unset (use the top-level Worker)                                                                |
| `env_file`                  | `.env.<environment>` next to the wrangler config, or `.env` when `environment` is unset         |
| `private_key`               | `DOTENV_PRIVATE_KEY_<SUFFIX>` derived from the env file name                                    |
| `cloudflare_api_token`      | `CLOUDFLARE_API_TOKEN`                                                                          |
| `cloudflare_global_api_key` | `CLOUDFLARE_GLOBAL_API_KEY` or `CLOUDFLARE_API_KEY`                                             |
| `cloudflare_email`          | `CLOUDFLARE_EMAIL`                                                                              |
| `cloudflare_account_id`     | `CLOUDFLARE_ACCOUNT_ID`, then `account_id` in the wrangler config                               |
| `dry_run`                   | `false`                                                                                         |

The Worker name follows the same rules as wrangler. With `environment`, the action uses `env.<environment>.name`, or `<name>-<environment>` when that name is unset. It fails when `env.<environment>` is missing from the config.

Authentication prefers an API token. Without a token, it uses a Global API Key together with the account email.

Outputs are `worker_name` and `secret_names`, a comma-separated list of the secret names.

A Worker that has never been deployed cannot receive secrets, so run this action after `wrangler deploy`. With the Cloudflare Vite plugin, set `wrangler_config` to the `wrangler.json` produced by the build and leave `environment` unset.

## Development

Node.js 24. The package manager is pnpm 11.20.0.

```sh
pnpm install
vp run ready
```

`ready` runs check, knip, test, and build in that order. The action entry point is `dist/index.js`, and that build output is committed.
