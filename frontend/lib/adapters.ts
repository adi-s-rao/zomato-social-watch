import { type ClassifiedPost, type RawPost } from "./api"
import { type Post, type PostSeverity, type PostCategory } from "@/components/dashboard/post-card"

function scoreToSeverity(score: number, isNoise: boolean): PostSeverity {
  if (isNoise) return "noise"
  if (score >= 8) return "critical"
  if (score >= 6) return "high"
  if (score >= 4) return "medium"
  return "low"
}

function formatTimeAgo(dateStr: string | null | undefined): string {
  if (!dateStr) return "unknown"
  const date = new Date(dateStr)
  if (isNaN(date.getTime())) return "unknown"
  const now = new Date()
  const diffMs = now.getTime() - date.getTime()
  const diffMins = Math.floor(diffMs / 60000)
  if (diffMins < 1) return "just now"
  if (diffMins < 60) return `${diffMins}m ago`
  const diffHours = Math.floor(diffMins / 60)
  if (diffHours < 24) return `${diffHours}h ago`
  return `${Math.floor(diffHours / 24)}d ago`
}

function formatEngagement(source: string, count: number): string {
  if (source === "reddit") return count > 0 ? `↑${count}` : ""
  if (source === "playstore" || source === "appstore") {
    const stars = Math.min(Math.max(count, 1), 5)
    return "⭐".repeat(stars)
  }
  if (source === "youtube") return count > 0 ? `${count} likes` : ""
  return count > 0 ? String(count) : ""
}

function formatSourceName(src: string, meta: Record<string, unknown>): string {
  if (src === "reddit") return `r/${(meta.subreddit as string) || "reddit"}`
  if (src === "google_news") return `Google News · ${(meta.publication as string) || ""}`.trimEnd()
  if (src === "rss") return (meta.publication as string) || "RSS News"
  if (src === "playstore") return "Play Store"
  if (src === "appstore") return "App Store"
  if (src === "youtube") return "YouTube"
  if (src === "quora") return "Quora"
  return src
}

function toCategory(cat: string): PostCategory {
  const valid: PostCategory[] = [
    "food_safety", "app_crisis", "agent_misconduct", "viral_negative",
    "partner_conflict", "competitor", "regulatory", "positive_pr", "noise",
  ]
  return valid.includes(cat as PostCategory) ? (cat as PostCategory) : "noise"
}

export function adaptPost(cp: ClassifiedPost): Post {
  const rp = cp.raw_post
  const refDate = rp?.published_at || cp.classified_at
  return {
    id: cp.id,
    score: cp.escalation_score,
    severity: scoreToSeverity(cp.escalation_score, cp.is_noise),
    category: toCategory(cp.category),
    categoryLabel: cp.category.replace(/_/g, " ").replace(/\b\w/g, (l) => l.toUpperCase()),
    source: formatSourceName(rp?.source ?? "", rp?.raw_metadata ?? {}),
    engagement: formatEngagement(rp?.source ?? "", rp?.engagement_count ?? 0),
    timeAgo: formatTimeAgo(refDate),
    content: (rp?.content ?? "").slice(0, 300),
    location: cp.location_final || "Unknown",
    authorType: cp.author_type.replace(/_/g, " ").replace(/\b\w/g, (l) => l.toUpperCase()),
    reasoning: cp.gemini_reasoning,
    url: rp?.url,
    noiseReason: cp.noise_reason ?? undefined,
    actions: {
      slackAlerted: cp.slack_alerted
        ? new Date(cp.classified_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
        : undefined,
      sheetsLogged: cp.sheets_logged,
      patternAlert: cp.pattern_flag,
    },
  }
}

export function adaptPosts(items: ClassifiedPost[]): Post[] {
  return items.map(adaptPost)
}

export function adaptRawPost(rp: RawPost): Post {
  return {
    id: rp.id,
    score: 0,
    severity: rp.is_spam ? "noise" : "low",
    category: "noise",
    categoryLabel: "Unclassified",
    source: formatSourceName(rp.source, rp.raw_metadata ?? {}),
    engagement: formatEngagement(rp.source, rp.engagement_count),
    timeAgo: formatTimeAgo(rp.published_at || rp.scraped_at),
    content: rp.content.slice(0, 300),
    location: "Unknown",
    authorType: rp.author ? "User" : "Unknown",
    reasoning: "",
    url: rp.url,
    noiseReason: undefined,
    actions: { slackAlerted: undefined, sheetsLogged: false, patternAlert: false },
  }
}

export function adaptRawPosts(items: RawPost[]): Post[] {
  return items.map(adaptRawPost)
}
