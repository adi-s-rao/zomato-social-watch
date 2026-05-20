"use client"

import { useState } from "react"
import { DashboardLayout } from "@/components/dashboard/dashboard-layout"
import {
  RawFeedHeader,
  RawFeedFilters,
  RawPostCard,
} from "@/components/dashboard/raw-feed"
import { Button } from "@/components/ui/button"
import { useRawPosts } from "@/lib/hooks"
import { adaptRawPosts } from "@/lib/adapters"

export default function RawFeedPage() {
  const [showNoiseOnly, setShowNoiseOnly] = useState(false)
  const [searchQuery, setSearchQuery] = useState("")

  const { data, isLoading } = useRawPosts({ show_noise: true, limit: 100 })

  const allPosts = data ? adaptRawPosts(data.items) : []

  const filteredPosts = allPosts.filter((post) => {
    if (showNoiseOnly && post.severity !== "noise" && post.category !== "noise") return false
    if (searchQuery) {
      const q = searchQuery.toLowerCase()
      if (!post.content.toLowerCase().includes(q) && !post.source.toLowerCase().includes(q)) return false
    }
    return true
  })

  return (
    <DashboardLayout>
      <div className="space-y-6 max-w-5xl">
        <RawFeedHeader
          showNoiseOnly={showNoiseOnly}
          onShowNoiseOnlyChange={setShowNoiseOnly}
          onExport={() => {}}
          totalPosts={data?.total ?? 0}
        />

        <RawFeedFilters searchQuery={searchQuery} onSearchChange={setSearchQuery} />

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
              <p className="text-lg font-medium text-[#1C1C1C] mb-1">No posts yet</p>
              <p className="text-sm text-[#9C9C9C]">
                Trigger a scraper from Settings to start collecting data.
              </p>
            </div>
          )}

          {filteredPosts.map((post) => (
            <RawPostCard key={post.id} post={post} onEscalate={() => {}} />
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
