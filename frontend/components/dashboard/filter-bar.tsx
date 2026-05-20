"use client"

import { useState } from "react"
import { cn } from "@/lib/utils"

interface FilterState {
  category?: string
  source?: string
  location?: string
  min_score?: number
}

interface FilterBarProps {
  onFilterChange?: (filters: FilterState) => void
}

const severityFilters = [
  { id: "all", label: "All", min_score: undefined },
  { id: "critical", label: "Critical", min_score: 8.0 },
  { id: "high", label: "High", min_score: 6.0 },
  { id: "medium", label: "Medium", min_score: 4.0 },
]

const dropdowns = [
  { id: "source", label: "Source" },
  { id: "location", label: "Location" },
  { id: "time", label: "Time" },
]

export function FilterBar({ onFilterChange }: FilterBarProps) {
  const [activeFilter, setActiveFilter] = useState("all")

  const handleSeverityChange = (filterId: string, min_score: number | undefined) => {
    setActiveFilter(filterId)
    onFilterChange?.({ min_score })
  }

  return (
    <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-hide">
      {/* Severity Filters */}
      <div className="flex items-center gap-2">
        {severityFilters.map((filter) => (
          <button
            key={filter.id}
            onClick={() => handleSeverityChange(filter.id, filter.min_score)}
            className={cn(
              "px-4 py-2 rounded-full text-sm font-medium transition-colors whitespace-nowrap",
              activeFilter === filter.id
                ? "bg-[#FFE5E7] text-[#E23744] border border-[#E23744]/20"
                : "glass text-[#1C1C1C] hover:bg-white/80"
            )}
          >
            {filter.id === "critical" && (
              <span className="inline-block w-2 h-2 rounded-full bg-[#E23744] mr-2" />
            )}
            {filter.id === "high" && (
              <span className="inline-block w-2 h-2 rounded-full bg-[#F97316] mr-2" />
            )}
            {filter.id === "medium" && (
              <span className="inline-block w-2 h-2 rounded-full bg-[#FCD34D] mr-2" />
            )}
            {filter.label}
          </button>
        ))}
      </div>

      {/* Dropdown Filters (decorative — full filter UI is a future enhancement) */}
      <div className="flex items-center gap-2 ml-2">
        {dropdowns.map((dropdown) => (
          <button
            key={dropdown.id}
            className="px-4 py-2 rounded-full text-sm font-medium glass text-[#9C9C9C] hover:bg-white/80 whitespace-nowrap flex items-center gap-1"
          >
            {dropdown.label}
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
            </svg>
          </button>
        ))}
      </div>
    </div>
  )
}
