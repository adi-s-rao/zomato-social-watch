"use client"

import { X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { ScrollArea } from "@/components/ui/scroll-area"

const actionLogs = [
  {
    time: "2:31 PM",
    action: "Slack alert fired",
    details: "Food Safety · Bengaluru",
    type: "slack",
  },
  {
    time: "2:28 PM",
    action: "Sheets logged (7.8)",
    details: "Viral Negative · r/india",
    type: "sheets",
  },
  {
    time: "2:15 PM",
    action: "Sheets logged (7.2)",
    details: "Partner Conflict · National",
    type: "sheets",
  },
  {
    time: "2:14 PM",
    action: "Pattern alert fired",
    details: "SLA breach · NCR · 23 posts",
    type: "pattern",
  },
  {
    time: "2:10 PM",
    action: "Sheets logged (6.5)",
    details: "Agent Misconduct · Mumbai",
    type: "sheets",
  },
  {
    time: "2:05 PM",
    action: "Slack alert fired",
    details: "App Crisis · Delhi",
    type: "slack",
  },
  {
    time: "1:58 PM",
    action: "Sheets logged (6.8)",
    details: "Food Safety · Hyderabad",
    type: "sheets",
  },
  {
    time: "1:45 PM",
    action: "Sheets logged (7.0)",
    details: "Viral Negative · r/india",
    type: "sheets",
  },
]

interface ActionLogPanelProps {
  open: boolean
  onClose: () => void
}

export function ActionLogPanel({ open, onClose }: ActionLogPanelProps) {
  return (
    <>
      {/* Overlay */}
      {open && (
        <div
          className="fixed inset-0 bg-black/20 z-40"
          onClick={onClose}
        />
      )}

      {/* Panel */}
      <div
        className={cn(
          "fixed right-0 top-0 h-full w-full sm:w-[380px] glass z-50 flex flex-col transition-transform duration-300 rounded-l-3xl",
          open ? "translate-x-0" : "translate-x-full"
        )}
      >
        {/* Header */}
        <div className="p-4 border-b border-white/20 flex items-center justify-between">
          <h2 className="font-bold text-[#1C1C1C]">Action Log</h2>
          <Button
            variant="ghost"
            size="icon"
            onClick={onClose}
            className="rounded-xl"
          >
            <X className="h-5 w-5" />
          </Button>
        </div>

        {/* Logs */}
        <ScrollArea className="flex-1 p-4">
          <div className="space-y-3">
            {actionLogs.map((log, i) => (
              <div
                key={i}
                className="flex gap-3 p-3 bg-white/50 rounded-xl"
              >
                <div className="flex-shrink-0">
                  <span
                    className={cn(
                      "inline-flex items-center justify-center w-2 h-2 rounded-full",
                      log.type === "slack" && "bg-[#1BA672]",
                      log.type === "sheets" && "bg-[#3B82F6]",
                      log.type === "pattern" && "bg-[#E23744]"
                    )}
                  />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-[#1C1C1C] truncate">
                      {log.action}
                    </span>
                    <span className="text-xs text-[#9C9C9C] flex-shrink-0">
                      {log.time}
                    </span>
                  </div>
                  <p className="text-xs text-[#9C9C9C] mt-0.5 truncate">
                    {log.details}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </ScrollArea>
      </div>
    </>
  )
}
