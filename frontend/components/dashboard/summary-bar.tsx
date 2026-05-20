"use client"

import { FileText, AlertTriangle, Filter, TrendingUp, Activity } from "lucide-react"
import { useStats, usePatterns } from "@/lib/hooks"

export function SummaryBar() {
  const { data: stats, isLoading } = useStats()
  const { data: patterns } = usePatterns()

  const tiles = [
    {
      label: "Scraped",
      value: stats?.total_scraped_today ?? 0,
      sublabel: "today",
      icon: FileText,
      color: "#1C1C1C",
    },
    {
      label: "Classified",
      value: stats?.total_classified_today ?? 0,
      sublabel: "posts",
      icon: Activity,
      color: "#F97316",
    },
    {
      label: "Escalated",
      value: stats?.total_escalated_today ?? 0,
      sublabel: "posts",
      icon: AlertTriangle,
      color: "#E23744",
    },
    {
      label: "Filtered",
      value: stats ? stats.total_scraped_today - stats.total_classified_today : 0,
      sublabel: "as noise",
      icon: Filter,
      color: "#9C9C9C",
    },
    {
      label: "Patterns",
      value: patterns?.length ?? 0,
      sublabel: "active",
      icon: TrendingUp,
      color: "#1BA672",
    },
  ]

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
      {tiles.map((stat) => {
        const Icon = stat.icon
        return (
          <div key={stat.label} className="bg-white rounded-2xl p-4 shadow-sm">
            <div className="flex items-start justify-between mb-2">
              <Icon className="h-5 w-5" style={{ color: stat.color }} />
            </div>
            <p
              className={`text-2xl font-bold text-[#1C1C1C] font-mono ${
                isLoading ? "animate-pulse" : ""
              }`}
            >
              {isLoading ? "—" : stat.value.toLocaleString()}
            </p>
            <p className="text-sm text-[#9C9C9C]">{stat.label}</p>
            <p className="text-xs text-[#CFCFCF]">{stat.sublabel}</p>
          </div>
        )
      })}
    </div>
  )
}
