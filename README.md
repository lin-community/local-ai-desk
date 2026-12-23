# Local AI Desk

Cross-platform local AI RAG + MCP desktop showcase built with **Lin 0.20.2** (`grove.desktop` + `grove-webview` + `dialogs` + `agent` + `vec-index` + `mcp` + `kv`) and a lightweight **Vue 3 + TypeScript + Vite** frontend styled with **Lin Cyan Editorial** (light / dark dual theme synced via `localStorage['lin-doc-theme']`).

> Showcase application — intentionally **not** registered in `linlang-dev/packages`.

## Architecture

- **Desktop shell**: `grove.desktop` (pure Lin loopback HTTP server bound to `127.0.0.1:0`, 256-bit CSPRNG launch token verified in constant time, strict loopback `Host`/`Origin` enforcement) + `grove-webview@0.1.0` (thin native FFI driver for WebView2 / WKWebView / WebKit2GTK with `allowHttpsRemote = false`).
- **Fail-Closed capabilities**: Only `Capability.Dialogs` and `Capability.FsRead` are explicitly granted at startup; `FsWrite`, `NetHttp`, and `Clipboard` stay denied.
- **RAG retrieval**: Deterministic local character n-gram embeddings indexed inside `vec-index` (`HnswIndex`, cosine distance) with persistent metadata stored via `kv`.
- **MCP & Agent gate**: `mcp.McpServer` registers local tools (`rag.search`, `kv.read`, `fs.open_dialog`) disabled by default; calls fail closed until explicitly enabled by the user. `agent.ToolRegistry` / `AgentBudgets` enforce hard caps on tool calls and output size.
- **Native dialogs**: File picker delegates to `dialogs` only when `Capability.Dialogs` is granted, returning structured errors when native `libtinyfiledialogs` is unavailable.
- **Headless CI**: All backend tests and `--race` run cleanly via `grove.desktop.MockWebViewDriver` with **zero Xvfb / GUI display dependency**.

## Framework-Agnostic JS Bridge (React 10-Line Example)

The `window.__lin.invoke(cmd, args)` bridge injected by `grove.desktop` is completely framework-agnostic (works with Vue, React, Solid, or vanilla JS). Note that `grove.desktop`'s built-in `BridgeScript()` already unwraps `{ ok, dataJson, error }` and throws on failure:

```tsx
// Works in React / Vue / Solid / vanilla JS with grove.desktop's bridge:
async function invokeLin<T>(cmd: string, args?: unknown): Promise<T> {
  if (!window.__lin?.invoke) throw new Error('Lin desktop bridge unavailable');
  return (await window.__lin.invoke(cmd, args ?? {})) as T;
}

// Example: retrieve local HNSW vector matches inside a React component
export async function searchDocs(query: string) {
  return invokeLin<Array<{ id: number; title: string; score: number }>>(
    'rag.search',
    { query, topK: 5 }
  );
}
```

## Development & Verification

### Backend (Lin 0.20.2)

```sh
lin fetch .
lin fmt --check .
lin check --deny-warnings .
lin test --no-cache -v .
lin test --no-cache --race -v .
```

### Frontend (Node 22 + Vite 6)

```sh
cd frontend
npm ci
npm run build
```

When opened directly in a regular browser without the native desktop shell, the frontend gracefully falls back to an offline preview mode labeled `Preview Mode` (with all MCP tools still defaulting to disabled).

## Security Defaults

1. Binds strictly to `127.0.0.1:0` (ephemeral loopback port).
2. `grove-webview` launched with `allowHttpsRemote = false`.
3. Constant-time `X-Lin-Token` + loopback `Host`/`Origin` verification on every `/__lin/invoke` call.
4. No unauthenticated HTTP endpoint exposes the launch token.
5. Capabilities start empty and only `Dialogs` + `FsRead` are explicitly granted.
6. MCP tools start disabled (Fail-Closed) and reject calls until toggled on.

## License

Apache-2.0 — see [LICENSE](LICENSE).
