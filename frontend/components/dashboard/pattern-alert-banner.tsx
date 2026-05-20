"use client"

import { useState } from "react"
import { X, AlertTriangle } from "lucide-react"
import { Button } from "@/components/ui/button"

interface PatternAlertBannerProps {
  onViewPosts?: () => void
  onDismiss?: () => void
  pattern?: {
    category: string
    location: string
    post_count: number
  }
}

export function PatternAlertBanner({
  onViewPosts,
  onDismiss,
  pattern,
}: PatternAlertBannerProps) {
  const [dismissed, setDismissed] = useState(false)

  if (dismissed || !pattern) return null

  const categoryLabel = pattern.category.replace(/_/g, " ").replace(/\b\w/g, (l) => l.toUpperCase())

  return (
    <div className="bg-[#FFE5E7] border border-[#E23744]/20 rounded-2xl p-4">
      <div className="flex items-start gap-3">
        <div className="flex-shrink-0 w-8 h-8 rounded-full bg-[#E23744] flex items-center justify-center">
          <AlertTriangle className="h-4 w-4 text-white" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h3 className="font-bold text-[#1C1C1C] text-sm">
                Pattern Detected: {pattern.post_count} {categoryLabel} posts in {pattern.location}
              </h3>
              <div className="flex items-center gap-3 mt-1 text-sm">
                <span className="text-[#E23744] font-medium">{categoryLabel}</span>
                <span className="text-[#9C9C9C]">|</span>
                <span className="text-[#9C9C9C]">{pattern.location}</span>
                <span className="text-[#9C9C9C]">|</span>
                <button
                  onClick={onViewPosts}
                  className="text-[#E23744] hover:underline"
                >
                  View {pattern.post_count} posts →
                </button>
              </div>
            </div>
            <Button
              variant="ghost"
              size="icon"
              className="flex-shrink-0 rounded-xl hover:bg-[#E23744]/10"
              onClick={() => {
                setDismissed(true)
                onDismiss?.()
              }}
            >
              <X className="h-4 w-4 text-[#E23744]" />
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
