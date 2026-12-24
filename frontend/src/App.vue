<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { invokeLin, isLiveBridge } from './bridge'
import type { ChatMessage, DeskStatus, DocSummary, McpToolItem, SearchHit } from './types'

const theme = ref<'light' | 'dark'>('light')
const status = ref<DeskStatus | null>(null)
const docs = ref<DocSummary[]>([])
const tools = ref<McpToolItem[]>([])
const searchQuery = ref('')
const searchHits = ref<SearchHit[]>([])
const messages = ref<ChatMessage[]>([])
const chatInput = ref('')
const importTitle = ref('')
const importContent = ref('')
const busy = ref(false)
const errorBanner = ref('')

const live = computed(() => isLiveBridge())
const enabledToolCount = computed(() => tools.value.filter((t) => t.enabled).length)

function applyTheme(next: 'light' | 'dark') {
  theme.value = next
  document.documentElement.setAttribute('data-theme', next)
  document.documentElement.classList.toggle('dark', next === 'dark')
  try {
    localStorage.setItem('lin-doc-theme', next)
  } catch {
    // ignore storage errors in restricted webviews
  }
}

function toggleTheme() {
  applyTheme(theme.value === 'dark' ? 'light' : 'dark')
}

async function refreshAll() {
  errorBanner.value = ''
  try {
    const [st, docList, toolList] = await Promise.all([
      invokeLin<DeskStatus>('desk.status'),
      invokeLin<DocSummary[]>('rag.list'),
      invokeLin<McpToolItem[]>('mcp.list')
    ])
    status.value = st
    docs.value = docList
    tools.value = toolList
  } catch (err) {
    errorBanner.value = err instanceof Error ? err.message : String(err)
  }
}

async function ingestDocument() {
  const title = importTitle.value.trim()
  const content = importContent.value.trim()
  if (!title || !content) {
    errorBanner.value = 'Provide both a document title and text content.'
    return
  }
  busy.value = true
  errorBanner.value = ''
  try {
    await invokeLin<DocSummary>('rag.ingest', { title, content })
    importTitle.value = ''
    importContent.value = ''
    await refreshAll()
  } catch (err) {
    errorBanner.value = err instanceof Error ? err.message : String(err)
  } finally {
    busy.value = false
  }
}

async function pickNativeFiles() {
  errorBanner.value = ''
  try {
    const picked = await invokeLin<string[]>('dialogs.open_files', { title: 'Select Local Documents' })
    if (picked.length > 0) {
      await refreshAll()
    }
  } catch (err) {
    errorBanner.value = err instanceof Error ? err.message : String(err)
  }
}

async function runSearch() {
  const q = searchQuery.value.trim()
  if (!q) {
    searchHits.value = []
    return
  }
  busy.value = true
  errorBanner.value = ''
  try {
    searchHits.value = await invokeLin<SearchHit[]>('rag.search', { query: q, topK: 5 })
  } catch (err) {
    errorBanner.value = err instanceof Error ? err.message : String(err)
  } finally {
    busy.value = false
  }
}

async function toggleTool(tool: McpToolItem) {
  errorBanner.value = ''
  try {
    const updated = await invokeLin<McpToolItem>('mcp.set_enabled', {
      name: tool.name,
      enabled: !tool.enabled
    })
    const idx = tools.value.findIndex((t) => t.name === tool.name)
    if (idx >= 0) tools.value[idx] = updated
    await refreshAll()
  } catch (err) {
    errorBanner.value = err instanceof Error ? err.message : String(err)
  }
}

async function sendMessage() {
  const text = chatInput.value.trim()
  if (!text) return
  messages.value.push({
    id: `u-${Date.now()}`,
    role: 'user',
    content: text,
    citations: [],
    timestamp: new Date().toLocaleTimeString()
  })
  chatInput.value = ''
  busy.value = true
  errorBanner.value = ''
  try {
    const reply = await invokeLin<ChatMessage>('chat.ask', { message: text, topK: 3 })
    messages.value.push(reply)
    await refreshAll()
  } catch (err) {
    errorBanner.value = err instanceof Error ? err.message : String(err)
  } finally {
    busy.value = false
  }
}

onMounted(async () => {
  const current = document.documentElement.getAttribute('data-theme')
  theme.value = current === 'dark' ? 'dark' : 'light'
  await refreshAll()
  messages.value.push({
    id: 'welcome',
    role: 'assistant',
    content: 'Local AI Desk ready. Vector retrieval stays local (127.0.0.1:0, fail-closed capabilities). Enable MCP tools explicitly on the left when needed.',
    citations: [],
    timestamp: new Date().toLocaleTimeString()
  })
})
</script>

<template>
  <div class="desk-shell">
    <header class="topbar">
      <div class="brand">
        <div class="brand-mark">L</div>
        <div>
          <div class="brand-title">Local AI Desk</div>
          <div class="brand-sub">grove.webview · grove-webview · vec-index · mcp · agent</div>
        </div>
      </div>

      <div class="topbar-actions">
        <span class="pill mono">
          <span class="pill-dot" :class="{ warn: !live }"></span>
          {{ live ? 'IPC Live' : 'Preview Mode' }}
        </span>
        <span v-if="status" class="pill mono">{{ status.bindAddr }}</span>
        <button class="btn btn-sm" @click="toggleTheme">
          {{ theme === 'dark' ? 'Light' : 'Dark' }}
        </button>
      </div>
    </header>

    <main class="workspace">
      <aside class="sidebar">
        <section class="card">
          <div class="card-head">
            <h2 class="card-title">Runtime Snapshot</h2>
            <span class="mono" style="font-size: 11px; color: var(--lin-text-muted)">Fail-Closed</span>
          </div>
          <div class="kpi-grid">
            <div class="kpi">
              <div class="kpi-value tabular-nums">{{ status?.docCount ?? docs.length }}</div>
              <div class="kpi-label">Documents</div>
            </div>
            <div class="kpi">
              <div class="kpi-value tabular-nums">{{ status?.vectorCount ?? 0 }}</div>
              <div class="kpi-label">Vectors</div>
            </div>
            <div class="kpi">
              <div class="kpi-value tabular-nums">{{ enabledToolCount }}/{{ tools.length }}</div>
              <div class="kpi-label">MCP On</div>
            </div>
          </div>
        </section>

        <section class="card">
          <div class="card-head">
            <h2 class="card-title">Document Import</h2>
            <button class="btn btn-sm" @click="pickNativeFiles">Native Picker</button>
          </div>
          <div class="stack-8">
            <input v-model="importTitle" class="input" placeholder="e.g. architecture.md" />
            <textarea v-model="importContent" class="textarea" placeholder="Paste markdown or plain text to index locally..." />
            <button class="btn btn-primary" :disabled="busy" @click="ingestDocument">
              Ingest to vec-index
            </button>
          </div>
          <div class="stack-8" style="margin-top: 12px">
            <div v-for="doc in docs" :key="doc.id" class="list-item">
              <div class="list-item-title">{{ doc.title }}</div>
              <div class="list-item-meta tabular-nums">{{ doc.chars }} chars · {{ doc.chunks }} chunk(s)</div>
            </div>
          </div>
        </section>

        <section class="card">
          <div class="card-head">
            <h2 class="card-title">MCP Tools (Fail-Closed)</h2>
            <span class="mono" style="font-size: 11px; color: var(--lin-text-muted)">{{ enabledToolCount }} enabled</span>
          </div>
          <div class="stack-8">
            <div v-for="tool in tools" :key="tool.name" class="tool-row">
              <div>
                <div class="row-8">
                  <span class="list-item-title mono">{{ tool.name }}</span>
                  <span class="risk-badge" :class="`risk-${tool.risk}`">{{ tool.risk }}</span>
                </div>
                <div class="list-item-meta">{{ tool.description }}</div>
              </div>
              <button
                class="switch"
                :class="{ on: tool.enabled }"
                :aria-label="`Toggle ${tool.name}`"
                @click="toggleTool(tool)"
              >
                <span class="switch-thumb"></span>
              </button>
            </div>
          </div>
        </section>
      </aside>

      <section class="main-panel">
        <div class="card">
          <div class="card-head" style="margin-bottom: 8px">
            <h2 class="card-title">Vector Retrieval Panel</h2>
            <span class="mono" style="font-size: 11px; color: var(--lin-text-muted)">HNSW · Cosine</span>
          </div>
          <form class="row-8" @submit.prevent="runSearch">
            <input v-model="searchQuery" class="input" placeholder="Search indexed local knowledge..." />
            <button type="submit" class="btn btn-primary" :disabled="busy">Search</button>
          </form>
          <div v-if="searchHits.length > 0" class="search-results">
            <div v-for="hit in searchHits" :key="`${hit.docId}-${hit.id}`" class="hit-card">
              <div class="row-8" style="justify-content: space-between">
                <span class="list-item-title">{{ hit.title }}</span>
                <span class="mono tabular-nums" style="font-size: 11px; color: var(--lin-primary)">
                  {{ hit.score.toFixed(3) }}
                </span>
              </div>
              <div class="list-item-meta">{{ hit.snippet }}</div>
            </div>
          </div>
        </div>

        <div class="card chat-card">
          <div class="card-head">
            <h2 class="card-title">Assistant Conversation</h2>
            <span class="mono" style="font-size: 11px; color: var(--lin-text-muted)">No remote HTTPS allowed</span>
          </div>

          <div class="chat-log">
            <div v-if="errorBanner" class="notice">{{ errorBanner }}</div>
            <article v-for="msg in messages" :key="msg.id" class="msg" :class="msg.role">
              <div>{{ msg.content }}</div>
              <div v-if="msg.citations.length > 0" class="msg-meta">
                <span>Sources: {{ msg.citations.map((c) => c.title).join(', ') }}</span>
              </div>
              <div class="msg-meta">
                <span class="mono">{{ msg.role }}</span>
                <span>{{ msg.timestamp }}</span>
                <span v-if="msg.toolUsed" class="mono">tool={{ msg.toolUsed }}</span>
              </div>
            </article>
          </div>

          <form class="chat-compose" @submit.prevent="sendMessage">
            <input v-model="chatInput" class="input" placeholder="Ask a question grounded in your local documents..." />
            <button type="submit" class="btn btn-primary" :disabled="busy">Send</button>
          </form>
        </div>
      </section>
    </main>
  </div>
</template>
