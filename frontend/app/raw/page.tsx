"use client"

import { useState } from "react"
import { toast } from "sonner"
import { DashboardLayout } from "@/components/dashboard/dashboard-layout"
import {
  RawFeedHeader,
  RawFeedFilters,
  RawPostCard,
} from "@/components/dashboard/raw-feed"
import { Button } from "@/components/ui/button"
import { useRawPosts, useEscalatePost } from "@/lib/hooks"
import { adaptRawPosts } from "@/lib/adapters"
import { type RawPost } from "@/lib/api"

function getDateCutoffMs(dateRange: string): number | null {
  if (dateRange === "24h") return Date.now() - 86_400_000
  if (dateRange === "7d") return Date.now() - 7 * 86_400_000
  return null
}

function exportToCsv(items: RawPost[]) {
  const headers = [
    "id", "source", "author", "content", "url",
    "engagement_count", "published_at", "scraped_at", "is_classified", "is_spam",
  ]

  const escape = (v: unknown): string => {
    const s = v == null ? "" : String(v).replace(/"/g, '""')
    return `"${s}"`
  }

  const rows = items.map((rp) =>
    headers.map((h) => escape(rp[h as keyof RawPost])).join(",")
  )

  const csv = [headers.join(","), ...rows].join("\n")
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" })
  const url  = URL.createObjectURL(blob)
  const a    = document.createElement("a")
  a.href     = url
  a.download = `zomato_raw_feed_${new Date().toISOString().slice(0, 10)}.csv`
  a.click()
  URL.revokeObjectURL(url)
}

export default function RawFeedPage() {
  const [showNoiseOnly, setShowNoiseOnly]   = useState(false)
  const [searchQuery,   setSearchQuery]     = useState("")
  const [source,        setSource]          = useState("")
  const [dateRange,     setDateRange]       = useState("all")

  const escalate = useEscalatePost()

  const { data, isLoading } = useRawPosts({
    source: source || undefined,
    show_noise: true,
    limit: 100,
  })

  const cutoff = getDateCutoffMs(dateRange)

  const rawFiltered = (data?.items ?? []).filter((rp: RawPost) => {
    if (cutoff !== null) {
      const ts = new Date(rp.published_at || rp.scraped_at || "").getTime()
      if (isNaN(ts) || ts < cutoff) return false
    }
    return true
  })

  const allPosts = adaptRawPosts(rawFiltered)

  const filteredPosts = allPosts.filter((post) => {
    if (showNoiseOnly && post.severity !== "noise" && post.category !== "noise") return false
    if (searchQuery) {
      const q = searchQuery.toLowerCase()
      if (!post.content.toLowerCase().includes(q) && !post.source.toLowerCase().includes(q)) return false
    }
    return true
  })

  const handleExport = () => {
    if (rawFiltered.length === 0) {
      toast.error("Nothing to export")
      return
    }
    exportToCsv(rawFiltered)
    toast.success(`Exported ${rawFiltered.length} posts to CSV`)
  }

  const handleEscalate = async (postId: string) => {
    try {
      const result = await escalate.mutateAsync(postId)
      const actions = result.actions_fired.length
        ? ` · ${result.actions_fired.join(", ")}`
        : ""
      toast.success("Post escalated", {
        description: `Classified as viral_negative with score 8.5${actions}`,
      })
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Unknown error"
      toast.error("Escalation failed", { description: msg })
    }
  }

  return (
    <DashboardLayout>
      <div className="space-y-6 max-w-5xl">
        <RawFeedHeader
          showNoiseOnly={showNoiseOnly}
          onShowNoiseOnlyChange={setShowNoiseOnly}
          onExport={handleExport}
          totalPosts={data?.total ?? 0}
        />

        <RawFeedFilters
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          source={source}
          onSourceChange={setSource}
          dateRange={dateRange}
          onDateRangeChange={setDateRange}
        />

        <div className="space-y-4">
          {isLoading && (
            <div className="space-y-4">
              {[1, 2, 3].map((i) => (
                <div key={i} className="bg-white rounded-2xl p-6 shadow-sm animate-pulse">
                  <div className="h-4 bg-[#F4F4F4] rounded w-3/4 mb-3" />
                  <div className="h-3 bg-[#F4F4F4] rounded w-full mb-2" />
                  <div className="h-3 bg-[#F4F4F4] rounded w-5/6" />
                </div>
              ))}
            </div>
          )}

          {!isLoading && filteredPosts.length === 0 && (
            <div className="bg-white rounded-2xl p-12 text-center">
              <p className="text-lg font-medium text-[#1C1C1C] mb-1">No posts found</p>
              <p className="text-sm text-[#9C9C9C]">
                {source || dateRange !== "all" || searchQuery
                  ? "Try adjusting your filters."
                  : "Trigger a scraper from Settings to start collecting data."}
              </p>
            </div>
          )}

          {filteredPosts.map((post) => (
            <RawPostCard
              key={post.id}
              post={post}
              onEscalate={() => handleEscalate(post.id)}
              isEscalating={escalate.isPending && escalate.variables === post.id}
            />
          ))}
        </div>

        {data && data.total > 100 && !showNoiseOnly && !searchQuery && (
          <div className="flex justify-center pt-4">
            <Button variant="ghost" className="text-[#9C9C9C] hover:text-[#1C1C1C]">
              Load more posts ↓
            </Button>
          </div>
        )}
      </div>
    </DashboardLayout>
  )
}
