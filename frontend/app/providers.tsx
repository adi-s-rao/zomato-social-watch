"use client"

import { useEffect, useState } from "react"
import { QueryClientProvider } from "@tanstack/react-query"
import { queryClient } from "@/lib/query-client"

function persistToStorage() {
  if (typeof window === "undefined") return

  const CACHE_KEY = "zsw_query_cache"
  const MAX_AGE_MS = 1000 * 60 * 60 * 2 // 2 hours

  // Restore persisted cache on first load
  try {
    const raw = localStorage.getItem(CACHE_KEY)
    if (raw) {
      const { ts, cache } = JSON.parse(raw)
      if (Date.now() - ts < MAX_AGE_MS && Array.isArray(cache)) {
        cache.forEach(([key, data]: [unknown[], unknown]) => {
          queryClient.setQueryData(key, data)
        })
      }
    }
  } catch {
    // Corrupt cache — ignore
  }

  // Save cache to localStorage whenever React Query updates it
  queryClient.getQueryCache().subscribe(() => {
    try {
      const queries = queryClient.getQueryCache().findAll({ type: "active" })
      const serializable = queries
        .filter((q) => q.state.status === "success")
        .map((q) => [q.queryKey, q.state.data])
      localStorage.setItem(CACHE_KEY, JSON.stringify({ ts: Date.now(), cache: serializable }))
    } catch {
      // Storage full or serialization error — ignore
    }
  })
}

export function Providers({ children }: { children: React.ReactNode }) {
  const [hydrated, setHydrated] = useState(false)

  useEffect(() => {
    persistToStorage()
    setHydrated(true)
  }, [])

  // Render immediately — hydration just enables the persistence side-effect
  void hydrated

  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
}
