"use client"

import { X, MessageSquare, Check } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { type PatternAlert } from "@/lib/api"
import { useResolvePattern } from "@/lib/hooks"

interface PatternAlertModalProps {
  open: boolean
  onClose: () => void
  patterns: PatternAlert[]
}

export function PatternAlertModal({ open, onClose, patterns }: PatternAlertModalProps) {
  const resolvePattern = useResolvePattern()

  const pattern = patterns[0]

  if (!pattern) {
    return (
      <Dialog open={open} onOpenChange={onClose}>
        <DialogContent className="sm:max-w-[600px] rounded-3xl p-0 gap-0 glass border-0">
          <DialogHeader className="p-6 pb-4">
            <DialogTitle className="text-lg font-bold text-[#1C1C1C]">
              No Active Patterns
            </DialogTitle>
          </DialogHeader>
          <div className="px-6 pb-6 text-sm text-[#9C9C9C]">
            No active pattern alerts at the moment.
          </div>
        </DialogContent>
      </Dialog>
    )
  }

  const categoryLabel = pattern.category
    .replace(/_/g, " ")
    .replace(/\b\w/g, (l) => l.toUpperCase())

  const createdAt = new Date(pattern.created_at)
  const timeStr = createdAt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
  const dateStr = createdAt.toLocaleDateString([], { month: "short", day: "numeric" })

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-[600px] rounded-3xl p-0 gap-0 glass border-0">
        <DialogHeader className="p-6 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-[#E23744] flex items-center justify-center">
              <span className="text-white font-bold">!</span>
            </div>
            <DialogTitle className="text-lg font-bold text-[#1C1C1C]">
              Pattern Alert — {categoryLabel}
            </DialogTitle>
          </div>
        </DialogHeader>

        <div className="px-6 pb-6">
          {/* Stats */}
          <div className="flex items-center gap-4 text-sm text-[#9C9C9C] mb-6 flex-wrap">
            <span className="font-mono font-bold text-[#E23744]">
              {pattern.post_count} posts
            </span>
            <span>·</span>
            <span>{pattern.location}</span>
            <span>·</span>
            <span>
              {dateStr} at {timeStr}
            </span>
            {pattern.threshold_exceeded && (
              <>
                <span>·</span>
                <span className="font-mono font-bold text-[#E23744]">Threshold exceeded</span>
              </>
            )}
          </div>

          {/* All active patterns */}
          {patterns.length > 1 && (
            <div className="mb-6">
              <h4 className="text-sm font-medium text-[#1C1C1C] mb-3">
                All active patterns ({patterns.length})
              </h4>
              <div className="space-y-2">
                {patterns.map((p, i) => (
                  <div
                    key={p.id}
                    className="flex items-center gap-3 p-3 bg-white/50 rounded-xl text-sm"
                  >
                    <span className="text-xs text-[#9C9C9C] w-4">{i + 1}.</span>
                    <span className="font-medium text-[#1C1C1C] truncate">
                      {p.category.replace(/_/g, " ")} — {p.location}
                    </span>
                    <span className="ml-auto text-xs text-[#E23744] font-mono whitespace-nowrap">
                      {p.post_count} posts
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Sample Post IDs */}
          {pattern.sample_post_ids?.length > 0 && (
            <div className="mb-6">
              <h4 className="text-sm font-medium text-[#1C1C1C] mb-3">
                Sample posts ({Math.min(pattern.sample_post_ids.length, 5)})
              </h4>
              <div className="space-y-2">
                {pattern.sample_post_ids.slice(0, 5).map((id, i) => (
                  <div
                    key={id}
                    className="flex items-center gap-3 p-3 bg-white/50 rounded-xl"
                  >
                    <span className="text-xs text-[#9C9C9C] w-4">{i + 1}.</span>
                    <span className="text-xs font-mono text-[#9C9C9C] truncate">{id}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Actions */}
          <div className="flex flex-wrap items-center gap-3">
            <Button className="bg-[#E23744] hover:bg-[#B81F2C] rounded-xl gap-2">
              <MessageSquare className="h-4 w-4" />
              Alert {pattern.location} Ops
            </Button>
            <Button
              variant="ghost"
              className="rounded-xl gap-2 text-[#1BA672] hover:text-[#1BA672] hover:bg-[#1BA672]/10"
              onClick={() => {
                resolvePattern.mutate(pattern.id)
                onClose()
              }}
              disabled={resolvePattern.isPending}
            >
              <Check className="h-4 w-4" />
              Mark Resolved
            </Button>
            <Button
              variant="ghost"
              onClick={onClose}
              className="rounded-xl gap-2 text-[#9C9C9C] ml-auto"
            >
              <X className="h-4 w-4" />
              Dismiss
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
