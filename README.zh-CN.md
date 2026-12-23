# Local AI Desk

基于 **Lin 0.20.2**（`grove.desktop` + `grove-webview` + `dialogs` + `agent` + `vec-index` + `mcp` + `kv`）与轻量 **Vue 3 + TypeScript + Vite** 构建的跨平台本地 AI RAG + MCP 桌面样板应用。界面遵循 **Lin Cyan Editorial** 设计规范，支持亮 / 暗双主题切换（复用 `localStorage['lin-doc-theme']`）。

> 本仓库为 Showcase 应用样板，**不提交**至 `linlang-dev/packages` 包索引。

## 核心架构

- **桌面壳层**：`grove.desktop`（纯 Lin 环回服务，仅绑 `127.0.0.1:0`，256-bit CSPRNG 启动令牌恒定时间校验，严格校验环回 `Host`/`Origin`）+ `grove-webview@0.1.0`（WebView2 / WKWebView / WebKit2GTK 薄 FFI 驱动，禁用 `allowHttpsRemote`）。
- **Fail-Closed 能力白名单**：启动时仅显式授予 `Capability.Dialogs` 与 `Capability.FsRead`；其余能力（`FsWrite` / `NetHttp` / `Clipboard`）默认拒绝。
- **本地 RAG 检索**：使用确定性本地字符 n-gram 嵌入向量写入 `vec-index`（`HnswIndex`，余弦距离），文档元数据经 `kv` 持久化。
- **MCP 与 Agent 门禁**：`mcp.McpServer` 注册 `rag.search` / `kv.read` / `fs.open_dialog`，默认全部关闭；未显式开启时严格 Fail-Closed 拒收调用。
- **原生对话框**：文件选择通过 `dialogs` 调用，并受 `Capability.Dialogs` 门禁保护；缺失 `libtinyfiledialogs` 时优雅返回结构化错误。
- **无头 2-OS CI**：后端测试与 `--race` 全部通过 `grove.desktop.MockWebViewDriver` 在无头环境运行，**零 Xvfb / 显示器依赖**。

## 框架无关 JS 桥接示例（React 10 行接入）

`grove.desktop` 注入的 `window.__lin.invoke(cmd, args)` 完全框架无关（支持 Vue / React / Solid / 原生 JS），内置桥接脚本已自动解包 `{ ok, dataJson, error }` 并在失败时抛出异常：

```tsx
// 任何前端框架（React / Vue / Solid / 原生 JS）共用同一桥接契约：
async function invokeLin<T>(cmd: string, args?: unknown): Promise<T> {
  if (!window.__lin?.invoke) throw new Error('Lin 桌面桥接不可用');
  return (await window.__lin.invoke(cmd, args ?? {})) as T;
}

// 示例：在 React 组件中检索本地 HNSW 向量库
export async function searchDocs(query: string) {
  return invokeLin<Array<{ id: number; title: string; score: number }>>(
    'rag.search',
    { query, topK: 5 }
  );
}
```

## 本地构建与验证

### 后端（Lin 0.20.2）

```sh
lin fetch .
lin fmt --check .
lin check --deny-warnings .
lin test --no-cache -v .
lin test --no-cache --race -v .
```

### 前端（Node 22 + Vite 6）

```sh
cd frontend
npm ci
npm run build
```

直接在普通浏览器中打开前端时，会自动进入 `Preview Mode` 离线预览模式（所有 MCP 工具仍保持默认关闭）。

## 安全默认项

1. 仅绑定 `127.0.0.1:0`（临时环回端口）。
2. `grove-webview` 强制 `allowHttpsRemote = false`。
3. 所有 `/__lin/invoke` 请求执行恒定时间 `X-Lin-Token` 与环回 `Host`/`Origin` 校验。
4. 不暴露任何无鉴权 HTTP 端点返回启动令牌。
5. 能力白名单默认为空，仅显式授 `Dialogs` 与 `FsRead`。
6. MCP 工具默认全部禁用（Fail-Closed），仅在用户显式启用后放行。

## 许可证

Apache-2.0，详见 [LICENSE](LICENSE)。
