const API_BASE = "http://localhost:8000"

export interface RawPost {
  id: string
  source: string
  source_id: string
  content: string
  author: string | null
  url: string
  engagement_count: number
  scraped_at: string
  published_at: string | null
  is_classified: boolean
  is_spam: boolean
  raw_metadata: Record<string, any>
}

export interface ClassifiedPost {
  id: string
  raw_post_id: string
  category: string
  escalation_score: number
  severity_score: number
  reach_score: number
  recency_score: number
  category_weight: number
  is_noise: boolean
  noise_reason: string | null
  location_explicit: string | null
  location_inferred: string | null
  location_final: string | null
  author_type: string
  gemini_reasoning: string
  suggested_action: string
  pattern_flag: boolean
  slack_alerted: boolean
  sheets_logged: boolean
  classified_at: string
  actions_fired: string[]
  raw_post: RawPost
}

export interface PostsResponse {
  total: number
  limit: number
  offset: number
  items: ClassifiedPost[]
}

export interface RawPostsResponse {
  total: number
  limit: number
  offset: number
  items: RawPost[]
}

export interface StatsResponse {
  total_scraped_today: number
  total_classified_today: number
  total_escalated_today: number
  noise_rate: number
  top_source: string | null
  top_city: string | null
  top_category: string | null
  avg_score_today: number
  posts_by_category: Record<string, number>
  posts_by_source: Record<string, number>
  posts_by_city: Record<string, number>
  hourly_volume: { hour: number; count: number }[]
}

export interface PatternAlert {
  id: string
  category: string
  location: string
  post_count: number
  threshold_exceeded: boolean
  sample_post_ids: string[]
  created_at: string
  resolved_at: string | null
  slack_alerted: boolean
}

export interface PatternsResponse {
  items: PatternAlert[]
}

export interface ChatResponse {
  type: "response" | "slack_preview"
  message: string
  sql?: string
  data?: any[]
  total?: number
  target?: string
  preview_message?: string
}

export interface HealthResponse {
  status: string
  last_scrape: string | null
  post_count: number
}

export interface ClassifierStatus {
  unclassified_count: number
  classified_today: number
  estimated_minutes_to_clear: number
}

export const api = {
  getClassifiedPosts: async (params?: {
    category?: string
    location?: string
    min_score?: number
    source?: string
    limit?: number
    offset?: number
  }): Promise<PostsResponse> => {
    const query = new URLSearchParams()
    if (params?.category) query.set("category", params.category)
    if (params?.location) query.set("location", params.location)
    if (params?.min_score !== undefined) query.set("min_score", String(params.min_score))
    if (params?.source) query.set("source", params.source)
    if (params?.limit) query.set("limit", String(params.limit))
    if (params?.offset) query.set("offset", String(params.offset))
    const res = await fetch(`${API_BASE}/posts/classified?${query}`)
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return res.json()
  },

  getRawPosts: async (params?: {
    source?: string
    show_noise?: boolean
    limit?: number
    offset?: number
  }): Promise<RawPostsResponse> => {
    const query = new URLSearchParams()
    if (params?.source) query.set("source", params.source)
    if (params?.show_noise !== undefined) query.set("show_noise", String(params.show_noise))
    if (params?.limit) query.set("limit", String(params.limit))
    if (params?.offset) query.set("offset", String(params.offset))
    const res = await fetch(`${API_BASE}/posts/raw?${query}`)
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return res.json()
  },

  getStats: async (): Promise<StatsResponse> => {
    const res = await fetch(`${API_BASE}/stats`)
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return res.json()
  },

  getPatterns: async (): Promise<PatternAlert[]> => {
    const res = await fetch(`${API_BASE}/patterns`)
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const data: PatternsResponse = await res.json()
    return data.items ?? []
  },

  resolvePattern: async (id: string): Promise<void> => {
    await fetch(`${API_BASE}/patterns/${id}/resolve`, { method: "POST" })
  },

  chat: async (
    message: string,
    database: "raw" | "classified",
    history: { role: string; content: string }[]
  ): Promise<ChatResponse> => {
    const res = await fetch(`${API_BASE}/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message, database, history }),
    })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return res.json()
  },

  sendSlack: async (message: string, target: string): Promise<{ success: boolean }> => {
    const res = await fetch(`${API_BASE}/slack/send`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message, target }),
    })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return res.json()
  },

  triggerScraper: async (name: string): Promise<{ scraper: string; fetched: number; new_posts: number }> => {
    const res = await fetch(`${API_BASE}/scrapers/${name}/run`, { method: "POST" })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return res.json()
  },

  getScraperStatus: async (): Promise<Record<string, { last_run: string | null; post_count: number }>> => {
    const res = await fetch(`${API_BASE}/scrapers/status`)
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return res.json()
  },

  getHealth: async (): Promise<HealthResponse> => {
    const res = await fetch(`${API_BASE}/health`)
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return res.json()
  },

  getClassifierStatus: async (): Promise<ClassifierStatus> => {
    const res = await fetch(`${API_BASE}/classifier/status`)
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return res.json()
  },

  runAllScrapers: async (): Promise<{ total_new_posts: number; scrapers: Record<string, { fetched: number; new_posts: number; error?: string }> }> => {
    const res = await fetch(`${API_BASE}/scrapers/run-all`, { method: "POST" })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return res.json()
  },

  runClassifier: async (limit = 50): Promise<{ classified: number; escalated: number; quota_hit: boolean; remaining: number }> => {
    const res = await fetch(`${API_BASE}/classifier/run?limit=${limit}`, { method: "POST" })
    if (res.status === 409) throw new Error("Classifier already running")
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return res.json()
  },

  getSchedulerStatus: async (): Promise<{ running: boolean; paused: boolean }> => {
    const res = await fetch(`${API_BASE}/scheduler/status`)
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return res.json()
  },

  pauseScheduler: async (): Promise<{ status: string }> => {
    const res = await fetch(`${API_BASE}/scheduler/pause`, { method: "POST" })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return res.json()
  },

  resumeScheduler: async (): Promise<{ status: string }> => {
    const res = await fetch(`${API_BASE}/scheduler/resume`, { method: "POST" })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return res.json()
  },

  escalatePost: async (postId: string): Promise<{ status: string; classified_post_id: string; actions_fired: string[] }> => {
    const res = await fetch(`${API_BASE}/posts/raw/${postId}/escalate`, { method: "POST" })
    if (res.status === 409) throw new Error("Post is already classified")
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return res.json()
  },

  getPrompt: async (): Promise<{ prompt: string }> => {
    const res = await fetch(`${API_BASE}/classifier/prompt`)
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return res.json()
  },

  updatePrompt: async (prompt: string): Promise<{ status: string; length: number }> => {
    const res = await fetch(`${API_BASE}/classifier/prompt`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt }),
    })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return res.json()
  },
}
