"use client"

import { useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import {
  Home,
  FileText,
  BarChart3,
  MessageSquare,
  Settings,
  Menu,
  X,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"

const navItems = [
  { href: "/", label: "Home", icon: Home },
  { href: "/raw", label: "Raw Feed", icon: FileText },
  { href: "/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/settings", label: "Settings", icon: Settings },
]

export function Sidebar({
  onChatOpen,
}: {
  onChatOpen: () => void
}) {
  const pathname = usePathname()
  const [mobileOpen, setMobileOpen] = useState(false)

  return (
    <>
      {/* Mobile Toggle */}
      <Button
        variant="ghost"
        size="icon"
        className="fixed top-4 left-4 z-50 lg:hidden glass rounded-xl"
        onClick={() => setMobileOpen(!mobileOpen)}
      >
        {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
      </Button>

      {/* Mobile Overlay */}
      {mobileOpen && (
        <div
          className="fixed inset-0 bg-black/20 z-30 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={cn(
          "fixed left-0 top-0 h-full w-[220px] glass rounded-r-3xl z-40 flex flex-col transition-transform duration-300",
          mobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        )}
      >
        {/* Logo */}
        <div className="p-6 flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-[#E23744] flex items-center justify-center">
            <span className="text-white font-bold text-sm">Z</span>
          </div>
          <div>
            <span className="font-bold text-[#E23744]">Social Watch</span>
          </div>
        </div>

        {/* Navigation */}
        <nav className="flex-1 px-3 py-4 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon
            const isActive = pathname === item.href
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={cn(
                  "flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-colors",
                  isActive
                    ? "bg-[#FFE5E7] text-[#E23744] border-l-4 border-[#E23744]"
                    : "text-[#9C9C9C] hover:bg-[#F4F4F4] hover:text-[#1C1C1C]"
                )}
              >
                <Icon className="h-5 w-5" />
                {item.label}
              </Link>
            )
          })}

          {/* Chat Button */}
          <button
            onClick={() => {
              onChatOpen()
              setMobileOpen(false)
            }}
            className="flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium text-[#9C9C9C] hover:bg-[#F4F4F4] hover:text-[#1C1C1C] w-full transition-colors"
          >
            <MessageSquare className="h-5 w-5" />
            Chat
          </button>
        </nav>

        {/* Footer */}
        <div className="p-4 text-xs text-[#9C9C9C]">
          <p>v1.0.0</p>
          <p className="mt-1">Made with Gemini 2.0 Flash</p>
        </div>
      </aside>

      {/* Mobile Bottom Nav */}
      <nav className="fixed bottom-0 left-0 right-0 glass rounded-t-2xl z-40 lg:hidden">
        <div className="flex items-center justify-around py-2">
          {navItems.slice(0, 3).map((item) => {
            const Icon = item.icon
            const isActive = pathname === item.href
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex flex-col items-center gap-1 px-4 py-2 rounded-xl text-xs font-medium transition-colors",
                  isActive ? "text-[#E23744]" : "text-[#9C9C9C]"
                )}
              >
                <Icon className="h-5 w-5" />
                {item.label}
              </Link>
            )
          })}
          <button
            onClick={onChatOpen}
            className="flex flex-col items-center gap-1 px-4 py-2 rounded-xl text-xs font-medium text-[#9C9C9C]"
          >
            <MessageSquare className="h-5 w-5" />
            Chat
          </button>
          <Link
            href="/settings"
            className={cn(
              "flex flex-col items-center gap-1 px-4 py-2 rounded-xl text-xs font-medium transition-colors",
              pathname === "/settings" ? "text-[#E23744]" : "text-[#9C9C9C]"
            )}
          >
            <Settings className="h-5 w-5" />
            Settings
          </Link>
        </div>
      </nav>
    </>
  )
}
