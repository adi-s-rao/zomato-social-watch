"use client"

import { ExternalLink, MessageSquare, Check, MapPin, User } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

export type PostSeverity = "critical" | "high" | "medium" | "low" | "noise"
export type PostCategory =
  | "food_safety"
  | "app_crisis"
  | "agent_misconduct"
  | "viral_negative"
  | "partner_conflict"
  | "competitor"
  | "regulatory"
  | "positive_pr"
  | "noise"

export interface Post {
  id: string
  score: number
  severity: PostSeverity
  category: PostCategory
  categoryLabel: string
  source: string
  engagement: string
  timeAgo: string
  content: string
  location: string
  authorType: string
  reasoning: string
  url?: string
  noiseReason?: string
  actions: {
    slackAlerted?: string
    sheetsLogged?: boolean
    patternAlert?: boolean
  }
}

const severityColors: Record<PostSeverity, { bg: string; text: string; border?: string }> = {
  critical: { bg: "bg-[#E23744]", text: "text-white" },
  high: { bg: "bg-[#F97316]", text: "text-white" },
  medium: { bg: "bg-[#FCD34D]", text: "text-[#1C1C1C]" },
  low: { bg: "bg-[#F4F4F4]", text: "text-[#9C9C9C]" },
  noise: { bg: "bg-[#F4F4F4]", text: "text-[#9C9C9C]" },
}

const categoryColors: Record<PostCategory, { bg: string; text: string }> = {
  food_safety: { bg: "bg-[#FFE5E7]", text: "text-[#E23744]" },
  app_crisis: { bg: "bg-[#FFE5E7]", text: "text-[#E23744]" },
  agent_misconduct: { bg: "bg-[#FED7AA]", text: "text-[#C2410C]" },
  viral_negative: { bg: "bg-[#FED7AA]", text: "text-[#C2410C]" },
  partner_conflict: { bg: "bg-[#FED7AA]", text: "text-[#C2410C]" },
  competitor: { bg: "bg-[#FEF3C7]", text: "text-[#92400E]" },
  regulatory: { bg: "bg-[#FEF3C7]", text: "text-[#92400E]" },
  positive_pr: { bg: "bg-[#D1FAE5]", text: "text-[#1BA672]" },
  noise: { bg: "bg-[#F4F4F4]", text: "text-[#9C9C9C]" },
}

interface PostCardProps {
  post: Post
  onViewPost?: () => void
  onAskChatbot?: () => void
  onMarkResolved?: () => void
}

export function PostCard({
  post,
  onViewPost,
  onAskChatbot,
  onMarkResolved,
}: PostCardProps) {
  const severityStyle = severityColors[post.severity]
  const categoryStyle = categoryColors[post.category]
  const isCritical = post.severity === "critical"

  return (
    <div
      className={cn(
        "bg-white rounded-2xl shadow-sm overflow-hidden",
        isCritical && "border-l-4 border-[#E23744] bg-[#FFF5F6]"
      )}
    >
      {/* Header */}
      <div className="p-4 pb-3">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            {/* Score Badge */}
            <span
              className={cn(
                "inline-flex items-center justify-center px-2.5 py-1 rounded-lg font-mono font-bold text-sm",
                severityStyle.bg,
                severityStyle.text
              )}
            >
              {post.score.toFixed(1)}
            </span>

            {/* Category Badge */}
            <span
              className={cn(
                "inline-flex items-center px-3 py-1 rounded-full text-xs font-medium",
                categoryStyle.bg,
                categoryStyle.text
              )}
            >
              {post.categoryLabel.toUpperCase()}
            </span>
          </div>

          {/* Source & Engagement */}
          <div className="text-right text-xs text-[#9C9C9C]">
            <p>{post.source}</p>
            <p>{post.engagement} · {post.timeAgo}</p>
          </div>
        </div>

        {/* Content */}
        <p className="mt-3 text-sm text-[#1C1C1C] line-clamp-2">
          &quot;{post.content}&quot;
        </p>

        {/* Location & Author Type */}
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

        {/* Reasoning */}
        <p className="mt-3 text-xs text-[#9C9C9C] italic pl-3 border-l-2 border-[#CFCFCF]">
          &quot;{post.reasoning}&quot;
        </p>

        {/* Action Badges */}
        {(post.actions.slackAlerted || post.actions.sheetsLogged) && (
          <div className="flex items-center gap-2 mt-3">
            {post.actions.slackAlerted && (
              <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-[#1BA672] text-white text-xs">
                <Check className="h-3 w-3" />
                Slack alerted {post.actions.slackAlerted}
              </span>
            )}
            {post.actions.sheetsLogged && (
              <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-[#3B82F6] text-white text-xs">
                Logged to Sheets
              </span>
            )}
            {post.actions.patternAlert && (
              <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-[#E23744] text-white text-xs">
                Pattern alert
              </span>
            )}
          </div>
        )}
      </div>

      {/* Actions */}
      <div className="px-4 py-3 border-t border-[#F4F4F4] flex items-center gap-2">
        {post.url ? (
          <a
            href={post.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs text-[#9C9C9C] hover:text-[#1C1C1C] rounded-lg hover:bg-accent transition-colors"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            View Post
          </a>
        ) : (
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs text-[#CFCFCF] rounded-lg cursor-not-allowed">
            <ExternalLink className="h-3.5 w-3.5" />
            No link
          </span>
        )}
        <Button
          variant="ghost"
          size="sm"
          onClick={onAskChatbot}
          className="text-xs text-[#9C9C9C] hover:text-[#1C1C1C] rounded-lg"
        >
          <MessageSquare className="h-3.5 w-3.5 mr-1.5" />
          Ask Chatbot
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={onMarkResolved}
          className="text-xs text-[#9C9C9C] hover:text-[#1BA672] rounded-lg ml-auto"
        >
          <Check className="h-3.5 w-3.5 mr-1.5" />
          Mark Resolved
        </Button>
      </div>
    </div>
  )
}
