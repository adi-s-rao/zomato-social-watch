"use client"

import { useState } from "react"
import {
  Check,
  Play,
  Pencil,
  Trash2,
  Plus,
  Eye,
  EyeOff,
  Loader2,
  Pause,
  Zap,
  Brain,
  FileText,
  ChevronDown,
  ChevronUp,
} from "lucide-react"
import { toast } from "sonner"
import { DashboardLayout } from "@/components/dashboard/dashboard-layout"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { Slider } from "@/components/ui/slider"
import { cn } from "@/lib/utils"
import {
  useTriggerScraper,
  useScraperStatus,
  useRunAllScrapers,
  useRunClassifier,
  useClassifierStatus,
  useSchedulerStatus,
  usePauseScheduler,
  useResumeScheduler,
  usePrompt,
  useUpdatePrompt,
} from "@/lib/hooks"

// ── Scrape + Classify Control Panel ────────────────────────────────────────

function ScrapeControlPanel() {
  const runAll       = useRunAllScrapers()
  const runClassify  = useRunClassifier()
  const { data: classifierStatus } = useClassifierStatus()
  const { data: schedulerStatus }  = useSchedulerStatus()
  const pauseSched   = usePauseScheduler()
  const resumeSched  = useResumeScheduler()

  const handleScrapeAll = async () => {
    try {
      const result = await runAll.mutateAsync()
      toast.success(`Scraped all sources`, {
        description: `${result.total_new_posts} new posts collected.`,
      })
    } catch {
      toast.error("Scrape failed", { description: "Make sure the backend is running." })
    }
  }

  const handleClassify = async () => {
    try {
      const result = await runClassify.mutateAsync(50)
      if (result.quota_hit) {
        toast.warning(`Gemini quota hit after ${result.classified} posts`, {
          description: `${result.remaining} posts still unclassified. Try again later.`,
        })
      } else {
        toast.success(`Classified ${result.classified} posts`, {
          description: `${result.escalated} escalated · ${result.remaining} still queued`,
        })
      }
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Unknown error"
      toast.error("Classification failed", { description: msg })
    }
  }

  const handleScheduler = async () => {
    try {
      if (schedulerStatus?.paused) {
        await resumeSched.mutateAsync()
        toast.success("Auto-scraper resumed")
      } else {
        await pauseSched.mutateAsync()
        toast.success("Auto-scraper paused")
      }
    } catch {
      toast.error("Failed to toggle scheduler")
    }
  }

  const unclassified = classifierStatus?.unclassified_count ?? 0
  const isPaused     = schedulerStatus?.paused ?? false

  return (
    <div className="bg-white rounded-2xl p-6 shadow-sm">
      <h2 className="text-lg font-bold text-[#1C1C1C] mb-1">Scrape &amp; Classify</h2>
      <p className="text-sm text-[#9C9C9C] mb-5">
        Run scrapers first to collect raw posts, then send them to Gemini for classification.
      </p>

      {/* Status row */}
      <div className="flex flex-wrap items-center gap-4 mb-5 p-3 bg-[#F4F4F4] rounded-xl text-sm">
        <span className="text-[#9C9C9C]">Unclassified posts:</span>
        <span className={cn("font-mono font-bold", unclassified > 0 ? "text-[#E23744]" : "text-[#1BA672]")}>
          {unclassified}
        </span>
        <span className="text-[#9C9C9C]">·</span>
        <span className="text-[#9C9C9C]">Est. Gemini time:</span>
        <span className="font-mono text-[#1C1C1C]">
          ~{classifierStatus?.estimated_minutes_to_clear ?? 0} min
        </span>
        <span className="text-[#9C9C9C]">·</span>
        <span className="text-[#9C9C9C]">Auto-scraper:</span>
        <span className={cn("font-medium", isPaused ? "text-[#F97316]" : "text-[#1BA672]")}>
          {isPaused ? "Paused" : "Running"}
        </span>
      </div>

      {/* Action buttons */}
      <div className="flex flex-wrap gap-3">
        <Button
          className="bg-[#1C1C1C] hover:bg-[#1C1C1C]/80 rounded-xl gap-2"
          onClick={handleScrapeAll}
          disabled={runAll.isPending}
        >
          {runAll.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Zap className="h-4 w-4" />}
          {runAll.isPending ? "Scraping…" : "Scrape All Sources"}
        </Button>

        <Button
          className="bg-[#E23744] hover:bg-[#B81F2C] rounded-xl gap-2"
          onClick={handleClassify}
          disabled={runClassify.isPending || unclassified === 0}
        >
          {runClassify.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Brain className="h-4 w-4" />}
          {runClassify.isPending
            ? "Classifying…"
            : `Classify ${unclassified > 0 ? `${Math.min(unclassified, 50)} Posts` : "(none queued)"}`}
        </Button>

        <Button
          variant="ghost"
          className={cn(
            "rounded-xl gap-2",
            isPaused
              ? "text-[#1BA672] hover:text-[#1BA672] hover:bg-[#1BA672]/10"
              : "text-[#F97316] hover:text-[#F97316] hover:bg-[#F97316]/10"
          )}
          onClick={handleScheduler}
          disabled={pauseSched.isPending || resumeSched.isPending}
        >
          {isPaused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
          {isPaused ? "Resume Auto-scraper" : "Pause Auto-scraper"}
        </Button>
      </div>
    </div>
  )
}

// ── Gemini Prompt Editor ────────────────────────────────────────────────────

function PromptEditorSection() {
  const { data, isLoading } = usePrompt()
  const updatePrompt = useUpdatePrompt()
  const [expanded, setExpanded] = useState(false)
  const [draft, setDraft] = useState<string | null>(null)

  const currentPrompt = data?.prompt ?? ""
  const displayText = draft ?? currentPrompt

  const isDirty = draft !== null && draft !== currentPrompt

  const handleSave = async () => {
    if (!draft) return
    try {
      await updatePrompt.mutateAsync(draft)
      setDraft(null)
      toast.success("Prompt saved", { description: "Gemini will use the updated prompt on next classification." })
    } catch {
      toast.error("Failed to save prompt", { description: "Make sure the backend is running." })
    }
  }

  const handleReset = () => setDraft(null)

  return (
    <div className="bg-white rounded-2xl p-6 shadow-sm">
      <button
        onClick={() => setExpanded((v) => !v)}
        className="w-full flex items-center justify-between text-left"
      >
        <div className="flex items-center gap-2">
          <FileText className="h-5 w-5 text-[#9C9C9C]" />
          <div>
            <h2 className="text-lg font-bold text-[#1C1C1C]">Gemini Classifier Prompt</h2>
            <p className="text-sm text-[#9C9C9C]">View and edit the system prompt sent to Gemini for every post</p>
          </div>
        </div>
        {expanded ? <ChevronUp className="h-5 w-5 text-[#9C9C9C] flex-shrink-0" /> : <ChevronDown className="h-5 w-5 text-[#9C9C9C] flex-shrink-0" />}
      </button>

      {expanded && (
        <div className="mt-4 space-y-3">
          {isLoading ? (
            <div className="h-48 bg-[#F4F4F4] rounded-xl animate-pulse" />
          ) : (
            <textarea
              value={displayText}
              onChange={(e) => setDraft(e.target.value)}
              rows={20}
              className="w-full font-mono text-xs text-[#1C1C1C] bg-[#F4F4F4] rounded-xl p-4 resize-y outline-none focus:ring-2 focus:ring-[#E23744]/30 border border-transparent focus:border-[#E23744]/20"
              spellCheck={false}
            />
          )}

          {!isLoading && (
            <div className="flex items-center justify-between">
              <span className="text-xs text-[#9C9C9C]">
                {displayText.length} characters · Changes apply to the next classification run
              </span>
              <div className="flex gap-2">
                {isDirty && (
                  <Button variant="ghost" size="sm" className="rounded-xl text-[#9C9C9C]" onClick={handleReset}>
                    Discard
                  </Button>
                )}
                <Button
                  size="sm"
                  className="rounded-xl bg-[#1BA672] hover:bg-[#1BA672]/90"
                  onClick={handleSave}
                  disabled={!isDirty || updatePrompt.isPending}
                >
                  {updatePrompt.isPending ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : null}
                  Save Prompt
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// ── API Keys ────────────────────────────────────────────────────────────────

function APIKeysSection() {
  const [showKeys, setShowKeys] = useState<Record<string, boolean>>({})

  const apiKeys = [
    { id: "gemini", label: "Gemini API Key", tested: true },
    { id: "sheets", label: "Google Sheets ID", tested: true },
    { id: "slack", label: "Slack Webhook URL", tested: true },
  ]

  return (
    <div className="bg-white rounded-2xl p-6 shadow-sm">
      <h2 className="text-lg font-bold text-[#1C1C1C] mb-4">API Keys</h2>
      <div className="space-y-4">
        {apiKeys.map((key) => (
          <div key={key.id} className="flex items-center gap-3">
            <label className="text-sm text-[#9C9C9C] w-36 flex-shrink-0">{key.label}:</label>
            <div className="flex-1 relative min-w-0">
              <Input
                type={showKeys[key.id] ? "text" : "password"}
                value="••••••••••••••••••"
                readOnly
                className="pr-10 rounded-xl bg-[#F4F4F4] border-none"
              />
              <button
                onClick={() => setShowKeys((prev) => ({ ...prev, [key.id]: !prev[key.id] }))}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#9C9C9C] hover:text-[#1C1C1C]"
              >
                {showKeys[key.id] ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            <Button
              variant="ghost"
              size="sm"
              className={cn(
                "rounded-xl gap-1.5 flex-shrink-0",
                key.tested ? "text-[#1BA672] hover:text-[#1BA672] hover:bg-[#1BA672]/10" : "text-[#9C9C9C]"
              )}
            >
              {key.tested && <Check className="h-4 w-4" />}
              Test
            </Button>
          </div>
        ))}
      </div>
    </div>
  )
}

// ── Per-scraper controls ────────────────────────────────────────────────────

function formatLastRun(iso: string | null | undefined): string {
  if (!iso) return "Never"
  const date = new Date(iso)
  if (isNaN(date.getTime())) return "Never"
  const diffMs  = Date.now() - date.getTime()
  const diffMin = Math.floor(diffMs / 60000)
  if (diffMin < 1) return "Just now"
  if (diffMin < 60) return `${diffMin} min ago`
  const diffH = Math.floor(diffMin / 60)
  if (diffH < 24) return `${diffH}h ago`
  return `${Math.floor(diffH / 24)}d ago`
}

function ScrapersSection() {
  const triggerScraper = useTriggerScraper()
  const { data: scraperStatus } = useScraperStatus()

  const scrapers = [
    { id: "reddit",      name: "Reddit" },
    { id: "google_news", name: "Google News" },
    { id: "rss",         name: "Indian RSS" },
    { id: "playstore",   name: "Play Store" },
    { id: "appstore",    name: "App Store" },
    { id: "youtube",     name: "YouTube" },
    { id: "quora",       name: "Quora" },
  ]

  const [scraperEnabled, setScraperEnabled] = useState(
    scrapers.reduce((acc, s) => ({ ...acc, [s.id]: true }), {} as Record<string, boolean>)
  )

  const handleRunNow = async (scraperId: string, scraperName: string) => {
    try {
      await triggerScraper.mutateAsync(scraperId)
      toast.success(`${scraperName} scraper triggered`, {
        description: "New posts will appear in the Raw Feed shortly.",
      })
    } catch {
      toast.error(`Failed to trigger ${scraperName}`)
    }
  }

  return (
    <div className="bg-white rounded-2xl p-6 shadow-sm">
      <h2 className="text-lg font-bold text-[#1C1C1C] mb-4">Individual Scrapers</h2>
      <div className="space-y-3">
        {scrapers.map((scraper) => {
          const status   = scraperStatus?.[scraper.id]
          const lastRun  = formatLastRun(status?.last_run)
          const isRunning = triggerScraper.isPending && triggerScraper.variables === scraper.id

          return (
            <div key={scraper.id} className="flex items-center justify-between p-3 bg-[#F4F4F4] rounded-xl gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <Switch
                  checked={scraperEnabled[scraper.id]}
                  onCheckedChange={(checked) => setScraperEnabled((prev) => ({ ...prev, [scraper.id]: checked }))}
                />
                <span className="font-medium text-[#1C1C1C] truncate">{scraper.name}</span>
              </div>
              <div className="flex items-center gap-3 flex-shrink-0">
                <span className="text-sm text-[#9C9C9C] hidden sm:block">Last: {lastRun}</span>
                <Button
                  variant="ghost"
                  size="sm"
                  className="rounded-xl gap-1.5 text-[#9C9C9C] hover:text-[#1C1C1C]"
                  onClick={() => handleRunNow(scraper.id, scraper.name)}
                  disabled={isRunning}
                >
                  {isRunning ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
                  <span className="hidden sm:inline">{isRunning ? "Running…" : "Run now"}</span>
                </Button>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

// ── Thresholds ──────────────────────────────────────────────────────────────

function ThresholdsSection() {
  const [thresholds, setThresholds] = useState({ critical: 8.0, high: 6.0, patternPosts: 15, patternWindow: 30 })

  return (
    <div className="bg-white rounded-2xl p-6 shadow-sm">
      <h2 className="text-lg font-bold text-[#1C1C1C] mb-4">Escalation Thresholds</h2>
      <div className="space-y-6">
        {[
          { key: "critical" as const, label: "Critical (Slack alert)", color: "#E23744", min: 0, max: 10, step: 0.1, fmt: (v: number) => v.toFixed(1) },
          { key: "high"     as const, label: "High (Sheets log)",      color: "#F97316", min: 0, max: 10, step: 0.1, fmt: (v: number) => v.toFixed(1) },
        ].map(({ key, label, color, min, max, step, fmt }) => (
          <div key={key}>
            <div className="flex items-center justify-between mb-2">
              <label className="text-sm text-[#9C9C9C]">{label}</label>
              <span className="text-sm font-mono font-bold" style={{ color }}>{fmt(thresholds[key])}</span>
            </div>
            <Slider value={[thresholds[key]]} onValueChange={([v]) => setThresholds((p) => ({ ...p, [key]: v }))} min={min} max={max} step={step} className={`[&_[role=slider]]:bg-[${color}]`} />
          </div>
        ))}
        <div>
          <div className="flex items-center justify-between mb-2">
            <label className="text-sm text-[#9C9C9C]">Pattern alert min posts</label>
            <span className="text-sm font-mono font-bold text-[#1C1C1C]">{thresholds.patternPosts}</span>
          </div>
          <Slider value={[thresholds.patternPosts]} onValueChange={([v]) => setThresholds((p) => ({ ...p, patternPosts: v }))} min={5} max={50} step={1} />
        </div>
        <div>
          <div className="flex items-center justify-between mb-2">
            <label className="text-sm text-[#9C9C9C]">Pattern alert window</label>
            <span className="text-sm font-mono font-bold text-[#1C1C1C]">{thresholds.patternWindow} min</span>
          </div>
          <Slider value={[thresholds.patternWindow]} onValueChange={([v]) => setThresholds((p) => ({ ...p, patternWindow: v }))} min={10} max={120} step={5} />
        </div>
      </div>
    </div>
  )
}

// ── Slack Targets ───────────────────────────────────────────────────────────

function SlackTargetsSection() {
  const [targets, setTargets] = useState([
    { id: "1", name: "ncr ops",       channel: "#ncr-ops-team" },
    { id: "2", name: "bengaluru ops", channel: "#blr-ops-team" },
    { id: "3", name: "pr team",       channel: "#comms-pr" },
    { id: "4", name: "compliance",    channel: "#legal-compliance" },
  ])

  return (
    <div className="bg-white rounded-2xl p-6 shadow-sm">
      <h2 className="text-lg font-bold text-[#1C1C1C] mb-4">Slack Targets</h2>
      <div className="space-y-2">
        {targets.map((t) => (
          <div key={t.id} className="flex items-center justify-between p-3 bg-[#F4F4F4] rounded-xl gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-sm text-[#9C9C9C] truncate">&quot;{t.name}&quot;</span>
              <span className="text-[#9C9C9C] flex-shrink-0">→</span>
              <span className="text-sm font-mono text-[#3B82F6] truncate">{t.channel}</span>
            </div>
            <div className="flex items-center gap-1 flex-shrink-0">
              <Button variant="ghost" size="icon" className="rounded-xl h-8 w-8 text-[#9C9C9C] hover:text-[#1C1C1C]"><Pencil className="h-4 w-4" /></Button>
              <Button variant="ghost" size="icon" className="rounded-xl h-8 w-8 text-[#9C9C9C] hover:text-[#E23744]" onClick={() => setTargets((prev) => prev.filter((x) => x.id !== t.id))}><Trash2 className="h-4 w-4" /></Button>
            </div>
          </div>
        ))}
        <Button variant="ghost" className="w-full rounded-xl text-[#9C9C9C] hover:text-[#1C1C1C] border border-dashed border-[#CFCFCF] mt-2">
          <Plus className="h-4 w-4 mr-2" />Add target
        </Button>
      </div>
    </div>
  )
}

// ── Noise Filters ───────────────────────────────────────────────────────────

function NoiseFiltersSection() {
  const [filters, setFilters] = useState({ sarcastic: true, old: true, competitor: true, velocity: true, lowEngagement: true })
  const filterOptions = [
    { id: "sarcastic"     as const, label: "Filter sarcastic/emoji-only complaints" },
    { id: "old"           as const, label: "Filter posts older than 48 hours" },
    { id: "competitor"    as const, label: "Filter competitor-only mentions (no Zomato ref)" },
    { id: "velocity"      as const, label: "Enable velocity pattern detection" },
    { id: "lowEngagement" as const, label: "Filter single low-engagement generic complaints" },
  ]

  return (
    <div className="bg-white rounded-2xl p-6 shadow-sm">
      <h2 className="text-lg font-bold text-[#1C1C1C] mb-4">Noise Filter Overrides</h2>
      <div className="space-y-3">
        {filterOptions.map((opt) => (
          <div key={opt.id} className="flex items-center justify-between p-3 bg-[#F4F4F4] rounded-xl gap-3">
            <span className="text-sm text-[#1C1C1C]">{opt.label}</span>
            <Switch checked={filters[opt.id]} onCheckedChange={(v) => setFilters((p) => ({ ...p, [opt.id]: v }))} />
          </div>
        ))}
      </div>
    </div>
  )
}

// ── Page ────────────────────────────────────────────────────────────────────

export default function SettingsPage() {
  return (
    <DashboardLayout>
      <div className="space-y-6 max-w-3xl">
        <h1 className="text-xl font-bold text-[#1C1C1C]">Settings</h1>
        <ScrapeControlPanel />
        <PromptEditorSection />
        <APIKeysSection />
        <ScrapersSection />
        <ThresholdsSection />
        <SlackTargetsSection />
        <NoiseFiltersSection />
        <div className="flex items-center justify-end gap-3 pt-4">
          <Button variant="ghost" className="rounded-xl text-[#9C9C9C]">Reset to defaults</Button>
          <Button className="rounded-xl bg-[#1BA672] hover:bg-[#1BA672]/90">Save Settings</Button>
        </div>
      </div>
    </DashboardLayout>
  )
}
