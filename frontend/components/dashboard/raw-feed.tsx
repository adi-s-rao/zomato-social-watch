"use client"

import { ArrowUp, MapPin, User, Download, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"
import { type Post } from "./post-card"

interface RawPostCardProps {
  post: Post
  onEscalate?: () => void
  isEscalating?: boolean
}

export function RawPostCard({ post, onEscalate, isEscalating }: RawPostCardProps) {
  const isNoise = post.severity === "noise" || post.category === "noise"

  return (
    <div
      className={cn(
        "bg-white rounded-2xl shadow-sm overflow-hidden",
        isNoise && "opacity-60"
      )}
    >
      <div className="p-4">
        {/* Header */}
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            {isNoise ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#F4F4F4] text-[#9C9C9C] text-sm font-medium">
                <span className="w-2 h-2 rounded-full bg-[#9C9C9C]" />
                NOISE
              </span>
            ) : (
              <span
                className={cn(
                  "inline-flex items-center justify-center px-2.5 py-1 rounded-lg font-mono font-bold text-sm",
                  post.score >= 8
                    ? "bg-[#E23744] text-white"
                    : post.score >= 6
                    ? "bg-[#F97316] text-white"
                    : post.score >= 4
                    ? "bg-[#FCD34D] text-[#1C1C1C]"
                    : "bg-[#F4F4F4] text-[#9C9C9C]"
                )}
              >
                {post.score.toFixed(1)}
              </span>
            )}
            {!isNoise && (
              <span
                className={cn(
                  "inline-flex items-center px-3 py-1 rounded-full text-xs font-medium",
                  post.category === "competitor"
                    ? "bg-[#FEF3C7] text-[#92400E]"
                    : "bg-[#F4F4F4] text-[#9C9C9C]"
                )}
              >
                {post.categoryLabel.toUpperCase()}
              </span>
            )}
          </div>
          <div className="text-right text-xs text-[#9C9C9C]">
            <p>{post.source}</p>
            <p>
              {post.engagement} · {post.timeAgo}
            </p>
          </div>
        </div>

        {/* Content */}
        <p className="mt-3 text-sm text-[#1C1C1C]">
          &quot;{post.content}&quot;
        </p>

        {/* Noise Reason or Location/Author */}
        {isNoise ? (
          <div className="mt-3 p-3 bg-[#F4F4F4] rounded-xl">
            <p className="text-xs text-[#9C9C9C]">
              <span className="font-medium">Filtered because:</span>{" "}
              {post.reasoning}
            </p>
          </div>
        ) : (
          <div className="flex items-center gap-3 mt-3">
            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#F4F4F4] text-xs text-[#9C9C9C]">
              <MapPin className="h-3 w-3" />
              {post.location}
            </span>
            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#F4F4F4] text-xs text-[#9C9C9C]">
              <User className="h-3 w-3" />
              {post.authorType}
            </span>
          </div>
        )}

        {/* Reasoning for non-noise */}
        {!isNoise && (
          <p className="mt-3 text-xs text-[#9C9C9C] italic pl-3 border-l-2 border-[#CFCFCF]">
            &quot;{post.reasoning}&quot;
          </p>
        )}

        {/* Override Button for noise posts */}
        {isNoise && (
          <Button
            variant="ghost"
            size="sm"
            onClick={onEscalate}
            disabled={isEscalating}
            className="mt-3 text-xs text-[#E23744] hover:text-[#E23744] hover:bg-[#FFE5E7] rounded-lg"
          >
            {isEscalating
              ? <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
              : <ArrowUp className="h-3.5 w-3.5 mr-1.5" />}
            {isEscalating ? "Escalating…" : "Override: Escalate manually"}
          </Button>
        )}
      </div>
    </div>
  )
}

interface RawFeedHeaderProps {
  showNoiseOnly: boolean
  onShowNoiseOnlyChange: (value: boolean) => void
  onExport: () => void
  totalPosts: number
}

export function RawFeedHeader({
  showNoiseOnly,
  onShowNoiseOnlyChange,
  onExport,
  totalPosts,
}: RawFeedHeaderProps) {
  return (
    <div className="bg-white rounded-2xl p-4 shadow-sm">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-bold text-[#1C1C1C]">
            Raw Feed — All Posts (unfiltered)
          </h1>
          <p className="text-sm text-[#9C9C9C]">
            Showing {totalPosts.toLocaleString()} posts from last 24 hours
          </p>
        </div>
        <div className="flex items-center gap-4">
          <label className="flex items-center gap-2 text-sm text-[#9C9C9C]">
            <Switch
              checked={showNoiseOnly}
              onCheckedChange={onShowNoiseOnlyChange}
            />
            Show noise only
          </label>
          <Button
            variant="outline"
            size="sm"
            onClick={onExport}
            className="rounded-xl gap-2"
          >
            <Download className="h-4 w-4" />
            Export CSV
          </Button>
        </div>
      </div>
    </div>
  )
}

const RAW_SOURCES = [
  { value: "",            label: "All Sources" },
  { value: "reddit",      label: "Reddit" },
  { value: "google_news", label: "Google News" },
  { value: "rss",         label: "RSS News" },
  { value: "playstore",   label: "Play Store" },
  { value: "appstore",    label: "App Store" },
  { value: "youtube",     label: "YouTube" },
  { value: "quora",       label: "Quora" },
]

const DATE_RANGES = [
  { value: "all", label: "All time" },
  { value: "24h", label: "Last 24 h" },
  { value: "7d",  label: "Last 7 days" },
]

interface RawFeedFiltersProps {
  searchQuery: string
  onSearchChange: (value: string) => void
  source: string
  onSourceChange: (value: string) => void
  dateRange: string
  onDateRangeChange: (value: string) => void
}

export function RawFeedFilters({
  searchQuery,
  onSearchChange,
  source,
  onSourceChange,
  dateRange,
  onDateRangeChange,
}: RawFeedFiltersProps) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <select
        value={source}
        onChange={(e) => onSourceChange(e.target.value)}
        className="px-4 py-2 rounded-full text-sm font-medium bg-white/80 text-[#1C1C1C] border border-white/40 hover:bg-white cursor-pointer outline-none shadow-sm"
      >
        {RAW_SOURCES.map((s) => (
          <option key={s.value} value={s.value}>{s.label}</option>
        ))}
      </select>

      <select
        value={dateRange}
        onChange={(e) => onDateRangeChange(e.target.value)}
        className="px-4 py-2 rounded-full text-sm font-medium bg-white/80 text-[#1C1C1C] border border-white/40 hover:bg-white cursor-pointer outline-none shadow-sm"
      >
        {DATE_RANGES.map((d) => (
          <option key={d.value} value={d.value}>{d.label}</option>
        ))}
      </select>

      <Input
        placeholder="Search raw content..."
        value={searchQuery}
        onChange={(e) => onSearchChange(e.target.value)}
        className="flex-1 min-w-[200px] max-w-md bg-white/50 border-white/40 rounded-xl"
      />
    </div>
  )
}
