import type { ChatMessage, DeskStatus, DocSummary, McpToolItem, SearchHit } from './types'

const DEMO_DOCS: DocSummary[] = [
  { id: 1, title: 'grove-desktop-security.md', path: 'docs/grove-desktop-security.md', chars: 1840, chunks: 3 },
  { id: 2, title: 'lin-0.20.2-notes.md', path: 'docs/lin-0.20.2-notes.md', chars: 1290, chunks: 2 }
]

const DEMO_TOOLS: McpToolItem[] = [
  { name: 'rag.search', description: 'Search local HNSW vector store (read-only).', enabled: false, risk: 'low', calls: 0 },
  { name: 'kv.read', description: 'Read metadata entries from local KV store.', enabled: false, risk: 'low', calls: 0 },
  { name: 'fs.open_dialog', description: 'Open native OS file chooser via dialogs@0.1.2.', enabled: false, risk: 'medium', calls: 0 }
]

let demoMode = false

export function isLiveBridge(): boolean {
  return typeof window !== 'undefined' && typeof window.__lin?.invoke === 'function'
}

export async function invokeLin<T>(command: string, args?: unknown): Promise<T> {
  if (isLiveBridge()) {
    const raw = await window.__lin!.invoke(command, args ?? {})
    return raw as T
  }
  demoMode = true
  return handleDemoCommand<T>(command, (args ?? {}) as Record<string, unknown>)
}

export function isDemoMode(): boolean {
  return demoMode || !isLiveBridge()
}

function handleDemoCommand<T>(command: string, args: Record<string, unknown>): T {
  switch (command) {
    case 'desk.status':
      return {
        version: '0.1.0',
        bindAddr: '127.0.0.1:0 (preview)',
        backend: 'mock-preview',
        capabilities: ['dialogs', 'fs:read'],
        allowHttpsRemote: false,
        docCount: DEMO_DOCS.length,
        vectorCount: DEMO_DOCS.reduce((acc, d) => acc + d.chunks, 0),
        mcpEnabledCount: DEMO_TOOLS.filter((t) => t.enabled).length,
        mcpTotalCount: DEMO_TOOLS.length
      } satisfies DeskStatus as T
    case 'rag.list':
      return [...DEMO_DOCS] as T
    case 'rag.ingest': {
      const title = String(args.title ?? 'untitled.md').trim() || 'untitled.md'
      const content = String(args.content ?? '')
      const id = DEMO_DOCS.length + 1
      const doc: DocSummary = {
        id,
        title,
        path: String(args.path ?? `local/${title}`),
        chars: content.length,
        chunks: Math.max(1, Math.ceil(content.length / 400))
      }
      DEMO_DOCS.unshift(doc)
      return doc as T
    }
    case 'rag.search': {
      const q = String(args.query ?? '').trim().toLowerCase()
      const hits: SearchHit[] = DEMO_DOCS.slice(0, Number(args.topK ?? 5)).map((d, idx) => ({
        id: d.id,
        docId: d.id,
        title: d.title,
        snippet: q
          ? `Preview match for "${q}" inside ${d.title} (connect native shell for live HNSW vector scoring).`
          : `Indexed chunk from ${d.title}.`,
        score: Number((0.08 + idx * 0.11).toFixed(3))
      }))
      return hits as T
    }
    case 'mcp.list':
      return DEMO_TOOLS.map((t) => ({ ...t })) as T
    case 'mcp.set_enabled': {
      const name = String(args.name ?? '')
      const enabled = Boolean(args.enabled)
      const target = DEMO_TOOLS.find((t) => t.name === name)
      if (!target) throw new Error(`unknown tool: ${name}`)
      target.enabled = enabled
      return { ...target } as T
    }
    case 'chat.ask': {
      const message = String(args.message ?? '').trim()
      const enabledTools = DEMO_TOOLS.filter((t) => t.enabled)
      const hits: SearchHit[] = DEMO_DOCS.slice(0, 2).map((d, i) => ({
        id: d.id,
        docId: d.id,
        title: d.title,
        snippet: `Retrieved local context from ${d.title}`,
        score: Number((0.09 + i * 0.13).toFixed(3))
      }))
      const reply: ChatMessage = {
        id: `demo-${Date.now()}`,
        role: 'assistant',
        content: enabledTools.length === 0
          ? `Browser preview reply for "${message}". All MCP tools remain fail-closed (disabled). Run the Lin desktop binary for live vec-index HNSW search and AgentLoop execution.`
          : `Browser preview reply using ${enabledTools.map((t) => t.name).join(', ')} for "${message}".`,
        citations: hits,
        toolUsed: enabledTools[0]?.name,
        timestamp: new Date().toLocaleTimeString()
      }
      return reply as T
    }
    default:
      throw new Error(`command not available in preview: ${command}`)
  }
}
