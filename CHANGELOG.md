# Changelog

## 0.1.0 (2026-12-02)


### ⚠ BREAKING CHANGES

* cloudflare_global_api_key and cloudflare_email are removed. Use cloudflare_api_token or CLOUDFLARE_API_TOKEN.

### Features

* add working_directory input ([7031b2f](https://github.com/kentrino/dotenvx-worker-secrets-action/commit/7031b2f2dfd5ba5590c90cc972215b5ae69e5c6b))
* bootstrap the cloudflare worker dotenvx action ([2339108](https://github.com/kentrino/dotenvx-worker-secrets-action/commit/2339108b6f92e6773808b5cae870742e11296fdb))
* decrypt dotenvx env and upload worker secrets ([aaab143](https://github.com/kentrino/dotenvx-worker-secrets-action/commit/aaab143b5209811089638a0ecdd2874c331946bb))
* drop Global API Key authentication ([9f92970](https://github.com/kentrino/dotenvx-worker-secrets-action/commit/9f929709fd392a73189979f1acd1ea38360cb620))
* support Global API Key authentication again ([9352b2a](https://github.com/kentrino/dotenvx-worker-secrets-action/commit/9352b2a9be1771c2fa165eaa5e2c0c0aa3c4ef37))
* update secrets with one bulk API request ([581e5e6](https://github.com/kentrino/dotenvx-worker-secrets-action/commit/581e5e65a28246c46155c2232f6871b3c49b19ef))


### Bug Fixes

* detect untracked dist files in CI ([09dce63](https://github.com/kentrino/dotenvx-worker-secrets-action/commit/09dce63ecd898de4e90254a421f6a33944094b3f))
* name the env file and private key when decryption fails ([78a376e](https://github.com/kentrino/dotenvx-worker-secrets-action/commit/78a376ef99a21453cfbce059ee792f496c9ae47c))
* prefer wrangler account_id over CLOUDFLARE_ACCOUNT_ID ([ba1b8b7](https://github.com/kentrino/dotenvx-worker-secrets-action/commit/ba1b8b76cb3a3d28505e7719d419fb63a296c837))
* retry Cloudflare network errors and time out requests ([088581b](https://github.com/kentrino/dotenvx-worker-secrets-action/commit/088581bb9121f20d9ef0c09e53d0c5323f4fa9f1))
* set outputs only after secrets are updated ([dac96f1](https://github.com/kentrino/dotenvx-worker-secrets-action/commit/dac96f14989f3dd0b74e21d3d92947944b12a7ce))
* skip the private key when nothing is encrypted ([97221b6](https://github.com/kentrino/dotenvx-worker-secrets-action/commit/97221b6fb998718ce66c1d85244a926cce12de07))
* upload only encrypted values as secrets ([93c8629](https://github.com/kentrino/dotenvx-worker-secrets-action/commit/93c8629f2d1a73985f3aaa4a2332a1440c24fcfb))


### Performance

* shrink the committed action bundle ([73b52a4](https://github.com/kentrino/dotenvx-worker-secrets-action/commit/73b52a4388a619d54318bf4a583eb17787eaa352))


### Documentation

* document secret, environment, dry run, and Vite behavior ([71a5e41](https://github.com/kentrino/dotenvx-worker-secrets-action/commit/71a5e41ec3485967cc50fee8107901ec1686a461))
* say dry run needs no Cloudflare credentials of either kind ([bbb9ccb](https://github.com/kentrino/dotenvx-worker-secrets-action/commit/bbb9ccb5c4b6f3efb1d07a24d0a066f7612fe959))


### Miscellaneous

* commit dist so the action runs from a tag ([2f762c2](https://github.com/kentrino/dotenvx-worker-secrets-action/commit/2f762c2a0a9c68e2b3f5ef5a4d34b37cac81731a))
* keep releases pre-major before 1.0.0 ([b7dab67](https://github.com/kentrino/dotenvx-worker-secrets-action/commit/b7dab67229d7b4e6ed9ca5d79c03acb0e337c007))
* pin release workflow actions to commit SHAs ([80d9e4e](https://github.com/kentrino/dotenvx-worker-secrets-action/commit/80d9e4e79733f74f6707309ad1d152d22d66eea8))
* rename action to dotenvx-worker-secrets-action ([b80c474](https://github.com/kentrino/dotenvx-worker-secrets-action/commit/b80c4747b6e20a6bff34f9967f074f152490ba68))
* set initial release version to 0.1.0 ([d9929d9](https://github.com/kentrino/dotenvx-worker-secrets-action/commit/d9929d97b16b98c72c4bfceb546581673cb8906e))
* stop treating dist as a committed artifact ([9463fe2](https://github.com/kentrino/dotenvx-worker-secrets-action/commit/9463fe28d35942ca0ef9a33b0a50270eb46d913a))

## Changelog
