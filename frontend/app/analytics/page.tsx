"use client"

import { useState } from "react"
import { BarChart3, TrendingDown, MapPin, Activity } from "lucide-react"
import { DashboardLayout } from "@/components/dashboard/dashboard-layout"
import {
  KPITile,
  EscalationVolumeChart,
  CategoryBreakdownChart,
  SourceBreakdownChart,
  CityHeatmap,
  ScoreDistributionChart,
  TimeRangeToggle,
} from "@/components/dashboard/analytics-charts"
import { useStats } from "@/lib/hooks"

export default function AnalyticsPage() {
  const [timeRange, setTimeRange] = useState<"24h" | "7d" | "30d">("24h")
  const { data: stats, isLoading } = useStats()

  const topSourceCount = stats?.posts_by_source && stats.top_source
    ? stats.posts_by_source[stats.top_source] ?? 0
    : 0

  const topCityCount = stats?.posts_by_city && stats.top_city
    ? stats.posts_by_city[stats.top_city] ?? 0
    : 0

  const topSourceDisplay = stats?.top_source
    ? stats.top_source.replace(/_/g, " ").replace(/\b\w/g, (l) => l.toUpperCase())
    : "—"

  return (
    <DashboardLayout>
      <div className="space-y-6 max-w-6xl">
        {/* Page Header */}
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-bold text-[#1C1C1C]">Analytics</h1>
          <TimeRangeToggle value={timeRange} onChange={setTimeRange} />
        </div>

        {/* KPI Tiles */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <KPITile
            label="Avg Score"
            value={stats ? stats.avg_score_today.toFixed(1) : "—"}
            sublabel="escalated posts"
            icon={BarChart3}
            isLoading={isLoading}
          />
          <KPITile
            label="Noise Rate"
            value={stats ? `${(stats.noise_rate * 100).toFixed(1)}%` : "—"}
            sublabel="filtered out"
            icon={TrendingDown}
            isLoading={isLoading}
          />
          <KPITile
            label="Top Source"
            value={stats ? topSourceDisplay : "—"}
            sublabel={stats ? `${topSourceCount} posts` : "no data"}
            icon={Activity}
            isLoading={isLoading}
          />
          <KPITile
            label="Top City"
            value={stats ? (stats.top_city ?? "—") : "—"}
            sublabel={stats ? `${topCityCount} posts` : "no data"}
            icon={MapPin}
            isLoading={isLoading}
          />
        </div>

        {/* Row 2: Charts */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <EscalationVolumeChart data={stats?.hourly_volume} isLoading={isLoading} />
          <CategoryBreakdownChart data={stats?.posts_by_category} isLoading={isLoading} />
        </div>

        {/* Row 3: More Charts */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <SourceBreakdownChart data={stats?.posts_by_source} isLoading={isLoading} />
          <CityHeatmap data={stats?.posts_by_city} isLoading={isLoading} />
        </div>

        {/* Row 4: Score Distribution */}
        <ScoreDistributionChart />
      </div>
    </DashboardLayout>
  )
}
