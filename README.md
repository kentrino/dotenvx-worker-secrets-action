# cloudflare-worker-dotenvx-action

Cloudflare Worker 向けに dotenvx の env を扱う GitHub Action です。

```yaml
- uses: kentrino/cloudflare-worker-dotenvx-action@v0
```

## 開発

Node.js 24。パッケージマネージャは pnpm 11.20.0。

```sh
pnpm install
vp run ready
```

`ready` は check、knip、test、build を順に実行する。Action のエントリは `dist/index.js` で、このビルド結果をコミットする。
