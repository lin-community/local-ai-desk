export interface DocSummary {
  id: number
  title: string
  path: string
  chars: number
  chunks: number
}

export interface SearchHit {
  id: number
  docId: number
  title: string
  snippet: string
  score: number
}

export interface McpToolItem {
  name: string
  description: string
  enabled: boolean
  risk: 'low' | 'medium' | 'high'
  calls: number
}

export interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  citations: SearchHit[]
  toolUsed?: string
  timestamp: string
}

export interface DeskStatus {
  version: string
  bindAddr: string
  backend: string
  capabilities: string[]
  allowHttpsRemote: boolean
  docCount: number
  vectorCount: number
  mcpEnabledCount: number
  mcpTotalCount: number
}
