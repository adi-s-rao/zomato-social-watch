"use client"

import { useState } from "react"
import { DashboardLayout } from "@/components/dashboard/dashboard-layout"
import { SummaryBar } from "@/components/dashboard/summary-bar"
import { PatternAlertBanner } from "@/components/dashboard/pattern-alert-banner"
import { FilterBar } from "@/components/dashboard/filter-bar"
import { PostCard } from "@/components/dashboard/post-card"
import { PatternAlertModal } from "@/components/dashboard/pattern-alert-modal"
import { Button } from "@/components/ui/button"
import { useClassifiedPosts, usePatterns } from "@/lib/hooks"
import { adaptPosts } from "@/lib/adapters"

export default function DashboardPage() {
  const [patternModalOpen, setPatternModalOpen] = useState(false)
  const [limit, setLimit] = useState(20)
  const [filters, setFilters] = useState<{
    category?: string
    source?: string
    location?: string
    min_score?: number
  }>({})

  const { data, isLoading, error } = useClassifiedPosts({
    min_score: filters.min_score ?? 4.0,
    limit,
    category: filters.category,
    source: filters.source,
    location: filters.location,
  })

  const { data: patterns } = usePatterns()

  const posts = data ? adaptPosts(data.items.filter((p) => !p.is_noise)) : []
  const hasMore = data ? data.offset + data.limit < data.total : false

  if (error) {
    return (
      <DashboardLayout>
        <div className="p-8 bg-white rounded-2xl shadow-sm max-w-lg">
          <p className="text-[#E23744] font-medium mb-1">Backend unreachable</p>
          <p className="text-sm text-[#9C9C9C]">
            Make sure FastAPI is running on port 8000, then refresh.
          </p>
        </div>
      </DashboardLayout>
    )
  }

  return (
    <DashboardLayout>
      <div className="space-y-6 max-w-5xl">
        <SummaryBar />

        {patterns && patterns.length > 0 && (
          <PatternAlertBanner
            pattern={patterns[0]}
            onViewPosts={() => setPatternModalOpen(true)}
          />
        )}

        <FilterBar onFilterChange={setFilters} />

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

          {!isLoading && posts.length === 0 && (
            <div className="bg-white rounded-2xl p-12 text-center">
              <p className="text-lg font-medium text-[#1C1C1C] mb-1">No escalations yet</p>
              <p className="text-sm text-[#9C9C9C]">
                Posts are classified every 5 minutes. Trigger a scraper from Settings to start.
              </p>
            </div>
          )}

          {posts.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              onViewPost={() => window.open(post.url || "#", "_blank")}
              onAskChatbot={() => {}}
              onMarkResolved={() => {}}
            />
          ))}
        </div>

        {hasMore && (
          <div className="flex justify-center pt-4">
            <Button
              variant="ghost"
              className="text-[#9C9C9C] hover:text-[#1C1C1C]"
              onClick={() => setLimit((l) => l + 20)}
            >
              Load more posts ↓
            </Button>
          </div>
        )}
      </div>

      <PatternAlertModal
        open={patternModalOpen}
        onClose={() => setPatternModalOpen(false)}
        patterns={patterns ?? []}
      />
    </DashboardLayout>
  )
}
