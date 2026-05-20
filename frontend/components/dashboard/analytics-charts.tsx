"use client"

import { useState } from "react"
import { TrendingUp, TrendingDown, BarChart3, MapPin } from "lucide-react"
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  ReferenceLine,
} from "recharts"
import { cn } from "@/lib/utils"

// KPI Tile component
interface KPITileProps {
  label: string
  value: string
  sublabel: string
  delta?: string
  deltaType?: "up" | "down"
  icon: React.ElementType
  isLoading?: boolean
}

export function KPITile({
  label,
  value,
  sublabel,
  delta,
  deltaType,
  icon: Icon,
  isLoading,
}: KPITileProps) {
  return (
    <div className="bg-white rounded-2xl p-4 shadow-sm">
      <div className="flex items-center justify-between mb-2">
        <Icon className="h-5 w-5 text-[#9C9C9C]" />
        {delta && (
          <span
            className={cn(
              "flex items-center gap-1 text-xs font-medium",
              deltaType === "up" ? "text-[#1BA672]" : "text-[#E23744]"
            )}
          >
            {deltaType === "up" ? (
              <TrendingUp className="h-3 w-3" />
            ) : (
              <TrendingDown className="h-3 w-3" />
            )}
            {delta}
          </span>
        )}
      </div>
      {isLoading ? (
        <div className="animate-pulse">
          <div className="h-8 w-20 bg-[#F4F4F4] rounded mb-1" />
          <div className="h-4 w-24 bg-[#F4F4F4] rounded mb-1" />
          <div className="h-3 w-16 bg-[#F4F4F4] rounded" />
        </div>
      ) : (
        <>
          <p className="text-2xl font-bold text-[#1C1C1C] font-mono">{value}</p>
          <p className="text-sm text-[#9C9C9C]">{label}</p>
          <p className="text-xs text-[#CFCFCF]">{sublabel}</p>
        </>
      )}
    </div>
  )
}

// Escalation Volume Chart
function formatHour(hour: number): string {
  if (hour === 0) return "12 AM"
  if (hour < 12) return `${hour} AM`
  if (hour === 12) return "12 PM"
  return `${hour - 12} PM`
}

const fallbackEscalationData = [
  { time: "12 AM", count: 15 },
  { time: "4 AM", count: 8 },
  { time: "8 AM", count: 24 },
  { time: "12 PM", count: 43 },
  { time: "4 PM", count: 36 },
  { time: "8 PM", count: 53 },
  { time: "Now", count: 54 },
]

interface EscalationVolumeChartProps {
  data?: { hour: number; count: number }[]
  isLoading?: boolean
}

export function EscalationVolumeChart({ data, isLoading }: EscalationVolumeChartProps) {
  const chartData = data
    ? data.map((d) => ({ time: formatHour(d.hour), count: d.count }))
    : fallbackEscalationData

  return (
    <div className="bg-white rounded-2xl p-4 shadow-sm">
      <h3 className="font-bold text-[#1C1C1C] mb-4">Escalation Volume</h3>
      {isLoading ? (
        <div className="h-[250px] bg-[#F4F4F4] rounded-xl animate-pulse" />
      ) : (
        <div className="h-[250px]">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#F4F4F4" />
              <XAxis
                dataKey="time"
                tick={{ fontSize: 12, fill: "#9C9C9C" }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tick={{ fontSize: 12, fill: "#9C9C9C" }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: "#fff",
                  border: "1px solid #CFCFCF",
                  borderRadius: "12px",
                  fontSize: "12px",
                }}
              />
              <Area
                type="monotone"
                dataKey="count"
                stroke="#E23744"
                fill="#E23744"
                fillOpacity={0.2}
                name="Posts"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  )
}

// Category Breakdown Chart
const CATEGORY_COLORS: Record<string, string> = {
  food_safety: "#E23744",
  app_crisis: "#E23744",
  agent_misconduct: "#F97316",
  viral_negative: "#F97316",
  partner_conflict: "#F97316",
  competitor: "#FCD34D",
  regulatory: "#FCD34D",
  positive_pr: "#1BA672",
}

const FALLBACK_COLORS = ["#E23744", "#F97316", "#FCD34D", "#1BA672", "#3B82F6", "#9C9C9C"]

const fallbackCategoryData = [
  { name: "Food Safety", value: 25, color: "#E23744" },
  { name: "App Crisis", value: 18, color: "#E23744" },
  { name: "Agent Misconduct", value: 15, color: "#F97316" },
  { name: "Viral Negative", value: 12, color: "#F97316" },
  { name: "Partner Conflict", value: 10, color: "#F97316" },
  { name: "Competitor", value: 8, color: "#FCD34D" },
]

interface CategoryBreakdownChartProps {
  data?: Record<string, number>
  isLoading?: boolean
}

export function CategoryBreakdownChart({ data, isLoading }: CategoryBreakdownChartProps) {
  const chartData = data
    ? Object.entries(data)
        .map(([key, value], i) => ({
          name: key.replace(/_/g, " ").replace(/\b\w/g, (l) => l.toUpperCase()),
          value,
          color: CATEGORY_COLORS[key] ?? FALLBACK_COLORS[i % FALLBACK_COLORS.length],
        }))
        .sort((a, b) => b.value - a.value)
    : fallbackCategoryData

  return (
    <div className="bg-white rounded-2xl p-4 shadow-sm">
      <h3 className="font-bold text-[#1C1C1C] mb-4">Category Breakdown</h3>
      {isLoading ? (
        <div className="h-[250px] bg-[#F4F4F4] rounded-xl animate-pulse" />
      ) : (
        <>
          <div className="h-[250px]">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={chartData}
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={100}
                  paddingAngle={2}
                  dataKey="value"
                >
                  {chartData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#fff",
                    border: "1px solid #CFCFCF",
                    borderRadius: "12px",
                    fontSize: "12px",
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="grid grid-cols-2 gap-2 mt-4">
            {chartData.slice(0, 6).map((item) => (
              <div key={item.name} className="flex items-center gap-2">
                <span
                  className="w-2 h-2 rounded-full flex-shrink-0"
                  style={{ backgroundColor: item.color }}
                />
                <span className="text-xs text-[#9C9C9C] truncate">{item.name}</span>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  )
}

// Source Breakdown Chart
const SOURCE_COLORS: Record<string, string> = {
  reddit: "#FF4500",
  playstore: "#1BA672",
  appstore: "#3B82F6",
  google_news: "#9C9C9C",
  rss: "#6366F1",
  youtube: "#E23744",
  quora: "#B92B27",
}

const SOURCE_DISPLAY: Record<string, string> = {
  reddit: "Reddit",
  playstore: "Play Store",
  appstore: "App Store",
  google_news: "Google News",
  rss: "RSS",
  youtube: "YouTube",
  quora: "Quora",
}

const fallbackSourceData = [
  { name: "Reddit", posts: 412, color: "#FF4500" },
  { name: "Play Store", posts: 298, color: "#1BA672" },
  { name: "App Store", posts: 187, color: "#3B82F6" },
  { name: "News", posts: 156, color: "#9C9C9C" },
  { name: "YouTube", posts: 89, color: "#E23744" },
]

interface SourceBreakdownChartProps {
  data?: Record<string, number>
  isLoading?: boolean
}

export function SourceBreakdownChart({ data, isLoading }: SourceBreakdownChartProps) {
  const chartData = data
    ? Object.entries(data)
        .map(([key, posts]) => ({
          name: SOURCE_DISPLAY[key] ?? key,
          posts,
          color: SOURCE_COLORS[key] ?? "#9C9C9C",
        }))
        .sort((a, b) => b.posts - a.posts)
    : fallbackSourceData

  return (
    <div className="bg-white rounded-2xl p-4 shadow-sm">
      <h3 className="font-bold text-[#1C1C1C] mb-4">Source Breakdown</h3>
      {isLoading ? (
        <div className="h-[250px] bg-[#F4F4F4] rounded-xl animate-pulse" />
      ) : (
        <div className="h-[250px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} layout="vertical">
              <CartesianGrid strokeDasharray="3 3" stroke="#F4F4F4" />
              <XAxis
                type="number"
                tick={{ fontSize: 12, fill: "#9C9C9C" }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                type="category"
                dataKey="name"
                tick={{ fontSize: 12, fill: "#9C9C9C" }}
                axisLine={false}
                tickLine={false}
                width={80}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: "#fff",
                  border: "1px solid #CFCFCF",
                  borderRadius: "12px",
                  fontSize: "12px",
                }}
              />
              <Bar dataKey="posts" radius={[0, 4, 4, 0]}>
                {chartData.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={entry.color} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  )
}

// City Heatmap
const CITY_COORDS: Record<string, { x: number; y: number }> = {
  Bengaluru: { x: 77.59, y: 12.97 },
  Bangalore: { x: 77.59, y: 12.97 },
  Mumbai: { x: 72.88, y: 19.08 },
  Delhi: { x: 77.21, y: 28.61 },
  "New Delhi": { x: 77.21, y: 28.61 },
  Hyderabad: { x: 78.47, y: 17.38 },
  Chennai: { x: 80.27, y: 13.08 },
  Pune: { x: 73.86, y: 18.52 },
  Kolkata: { x: 88.36, y: 22.57 },
  Ahmedabad: { x: 72.57, y: 23.02 },
  Jaipur: { x: 75.79, y: 26.91 },
}

const fallbackCityData = [
  { name: "Bengaluru", posts: 89, x: 77.59, y: 12.97 },
  { name: "Mumbai", posts: 72, x: 72.88, y: 19.08 },
  { name: "Delhi", posts: 65, x: 77.21, y: 28.61 },
  { name: "Hyderabad", posts: 45, x: 78.47, y: 17.38 },
  { name: "Chennai", posts: 38, x: 80.27, y: 13.08 },
  { name: "Pune", posts: 32, x: 73.86, y: 18.52 },
  { name: "Kolkata", posts: 28, x: 88.36, y: 22.57 },
]

interface CityHeatmapProps {
  data?: Record<string, number>
  isLoading?: boolean
}

export function CityHeatmap({ data, isLoading }: CityHeatmapProps) {
  const cityData = data
    ? Object.entries(data)
        .map(([name, posts]) => ({ name, posts, ...(CITY_COORDS[name] ?? { x: 75, y: 20 }) }))
        .filter((c) => c.posts > 0)
    : fallbackCityData

  const maxPosts = Math.max(...cityData.map((c) => c.posts), 1)

  return (
    <div className="bg-white rounded-2xl p-4 shadow-sm">
      <h3 className="font-bold text-[#1C1C1C] mb-4">City Heatmap</h3>
      {isLoading ? (
        <div className="h-[250px] bg-[#F4F4F4] rounded-xl animate-pulse" />
      ) : (
        <>
          <div className="relative h-[250px] bg-[#F4F4F4] rounded-xl overflow-hidden">
            <svg
              viewBox="0 0 100 100"
              className="w-full h-full"
              preserveAspectRatio="xMidYMid meet"
            >
              <path
                d="M45,15 L55,12 L70,18 L75,25 L80,35 L78,50 L82,60 L78,70 L70,80 L55,85 L45,82 L35,75 L30,65 L28,50 L32,35 L38,25 Z"
                fill="#E5E5E5"
                stroke="#CFCFCF"
                strokeWidth="0.5"
              />
              {cityData.map((city) => {
                const x = ((city.x - 68) / 25) * 60 + 20
                const y = ((35 - city.y) / 25) * 60 + 20
                const ratio = city.posts / maxPosts
                const size = Math.max(3, ratio * 12)
                const color =
                  ratio > 0.7
                    ? "#E23744"
                    : ratio > 0.4
                    ? "#F97316"
                    : ratio > 0.2
                    ? "#FCD34D"
                    : "#9C9C9C"

                return (
                  <g key={city.name}>
                    <circle
                      cx={x}
                      cy={y}
                      r={size}
                      fill={color}
                      fillOpacity={0.6}
                      stroke={color}
                      strokeWidth={1}
                    />
                    <text
                      x={x}
                      y={y + size + 6}
                      textAnchor="middle"
                      fontSize="4"
                      fill="#9C9C9C"
                    >
                      {city.name}
                    </text>
                  </g>
                )
              })}
            </svg>
          </div>
          <div className="flex items-center justify-center gap-4 mt-4">
            {["Critical", "High", "Medium", "Low"].map((level, i) => (
              <div key={level} className="flex items-center gap-2">
                <span
                  className={cn(
                    "w-3 h-3 rounded-full",
                    i === 0
                      ? "bg-[#E23744]"
                      : i === 1
                      ? "bg-[#F97316]"
                      : i === 2
                      ? "bg-[#FCD34D]"
                      : "bg-[#9C9C9C]"
                  )}
                />
                <span className="text-xs text-[#9C9C9C]">{level}</span>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  )
}

// Score Distribution Chart (hardcoded — no per-score-bucket API data)
const scoreDistribution = [
  { range: "0-1", count: 450 },
  { range: "1-2", count: 320 },
  { range: "2-3", count: 180 },
  { range: "3-4", count: 85 },
  { range: "4-5", count: 42 },
  { range: "5-6", count: 38 },
  { range: "6-7", count: 45 },
  { range: "7-8", count: 32 },
  { range: "8-9", count: 28 },
  { range: "9-10", count: 12 },
]

export function ScoreDistributionChart() {
  return (
    <div className="bg-white rounded-2xl p-4 shadow-sm">
      <h3 className="font-bold text-[#1C1C1C] mb-4">Score Distribution</h3>
      <div className="h-[200px]">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={scoreDistribution}>
            <CartesianGrid strokeDasharray="3 3" stroke="#F4F4F4" />
            <XAxis
              dataKey="range"
              tick={{ fontSize: 10, fill: "#9C9C9C" }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              tick={{ fontSize: 12, fill: "#9C9C9C" }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: "#fff",
                border: "1px solid #CFCFCF",
                borderRadius: "12px",
                fontSize: "12px",
              }}
            />
            <ReferenceLine
              x="5-6"
              stroke="#E23744"
              strokeDasharray="3 3"
              label={{
                value: "Threshold (6.0)",
                position: "top",
                fontSize: 10,
                fill: "#E23744",
              }}
            />
            <Bar dataKey="count" radius={[4, 4, 0, 0]}>
              {scoreDistribution.map((entry, index) => {
                const score = parseInt(entry.range.split("-")[0])
                const color =
                  score >= 8
                    ? "#E23744"
                    : score >= 6
                    ? "#F97316"
                    : score >= 4
                    ? "#FCD34D"
                    : "#9C9C9C"
                return <Cell key={`cell-${index}`} fill={color} />
              })}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}

// Time Range Toggle
interface TimeRangeToggleProps {
  value: "24h" | "7d" | "30d"
  onChange: (value: "24h" | "7d" | "30d") => void
}

export function TimeRangeToggle({ value, onChange }: TimeRangeToggleProps) {
  const options = [
    { id: "24h", label: "24h" },
    { id: "7d", label: "7d" },
    { id: "30d", label: "30d" },
  ] as const

  return (
    <div className="flex items-center gap-1 glass rounded-full p-1">
      {options.map((option) => (
        <button
          key={option.id}
          onClick={() => onChange(option.id)}
          className={cn(
            "px-4 py-1.5 rounded-full text-sm font-medium transition-colors",
            value === option.id
              ? "bg-[#FFE5E7] text-[#E23744]"
              : "text-[#9C9C9C] hover:text-[#1C1C1C]"
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}
