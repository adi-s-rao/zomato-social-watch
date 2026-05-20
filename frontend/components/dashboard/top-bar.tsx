"use client"

import { Search, RefreshCw } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { useHealth } from "@/lib/hooks"

export function TopBar() {
  const { data: health, isError } = useHealth()

  const lastSyncText = (() => {
    if (isError) return null
    if (!health?.last_scrape) return "Connecting..."
    const date = new Date(health.last_scrape)
    return `Last sync: ${date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
  })()

  return (
    <header className="fixed top-0 left-0 lg:left-[220px] right-0 h-16 glass z-30 flex items-center justify-between px-4 lg:px-6 rounded-b-2xl">
      {/* Left spacer for mobile menu button */}
      <div className="w-10 lg:hidden" />

      {/* Title */}
      <h1 className="hidden lg:block font-bold text-lg text-[#1C1C1C]">
        Zomato Social Watch
      </h1>

      {/* Search */}
      <div className="flex-1 max-w-md mx-4">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#9C9C9C]" />
          <Input
            placeholder="Search posts..."
            className="pl-10 bg-white/50 border-white/40 rounded-xl h-10"
          />
        </div>
      </div>

      {/* Sync Status */}
      <div className="flex items-center gap-3">
        {lastSyncText && (
          <span className="hidden sm:inline text-sm text-[#9C9C9C]">
            {lastSyncText}
          </span>
        )}
        <Button
          variant="ghost"
          size="sm"
          className="gap-2 rounded-xl"
          style={{ color: isError ? "#E23744" : "#1BA672" }}
        >
          {isError ? (
            <>
              <span className="w-2 h-2 rounded-full bg-[#E23744]" />
              <span className="hidden sm:inline">Offline</span>
            </>
          ) : (
            <>
              <RefreshCw className="h-4 w-4" />
              <span className="hidden sm:inline">Live</span>
              <span className="w-2 h-2 rounded-full bg-[#1BA672] animate-pulse" />
            </>
          )}
        </Button>
      </div>
    </header>
  )
}
