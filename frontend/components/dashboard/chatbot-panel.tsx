"use client"

import { useState, useRef, useEffect } from "react"
import { X, Send, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"
import { ScrollArea } from "@/components/ui/scroll-area"
import { api } from "@/lib/api"
import { useSendSlack } from "@/lib/hooks"

interface SlackPreview {
  title: string
  content: string
  channel: string
  confirmed?: boolean
}

interface Message {
  id: string
  role: "user" | "ai"
  content: string
  time: string
  isLoading?: boolean
  slackPreview?: SlackPreview
}

const suggestionChips = [
  "Top escalations today",
  "Food safety last 7 days",
  "Noise rate by source",
  "Which city has most complaints today?",
]

interface ChatbotPanelProps {
  open: boolean
  onClose: () => void
}

export function ChatbotPanel({ open, onClose }: ChatbotPanelProps) {
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState("")
  const [database, setDatabase] = useState<"classified" | "raw">("classified")
  const [isLoading, setIsLoading] = useState(false)
  const scrollRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const sendSlack = useSendSlack()

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight
    }
  }, [messages])

  useEffect(() => {
    if (open) setTimeout(() => inputRef.current?.focus(), 300)
  }, [open])

  const sendMessage = async (text: string) => {
    const trimmed = text.trim()
    if (!trimmed || isLoading) return

    const now = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    const userMsg: Message = { id: `u-${Date.now()}`, role: "user", content: trimmed, time: now }
    const loadingMsg: Message = { id: `a-${Date.now()}`, role: "ai", content: "", time: now, isLoading: true }

    setMessages((prev) => [...prev, userMsg, loadingMsg])
    setInput("")
    setIsLoading(true)

    try {
      const history = messages
        .filter((m) => !m.isLoading)
        .map((m) => ({ role: m.role === "user" ? "user" : "model", content: m.content }))

      const response = await api.chat(trimmed, database, history)

      setMessages((prev) =>
        prev.map((m) =>
          m.id === loadingMsg.id
            ? {
                ...m,
                isLoading: false,
                content: response.type === "slack_preview" ? "" : response.message,
                slackPreview:
                  response.type === "slack_preview"
                    ? { title: "Slack Alert Preview", content: response.message, channel: response.target || "main" }
                    : undefined,
              }
            : m
        )
      )
    } catch {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === loadingMsg.id
            ? { ...m, isLoading: false, content: "Backend unreachable. Make sure FastAPI is running on port 8000." }
            : m
        )
      )
    } finally {
      setIsLoading(false)
    }
  }

  const confirmSlack = async (msgId: string, preview: SlackPreview) => {
    try {
      await sendSlack.mutateAsync({ message: preview.content, target: preview.channel })
      setMessages((prev) =>
        prev.map((m) => (m.id === msgId ? { ...m, slackPreview: { ...preview, confirmed: true } } : m))
      )
    } catch {
      // noop
    }
  }

  return (
    <>
      {open && <div className="fixed inset-0 bg-black/20 z-40 lg:bg-transparent" onClick={onClose} />}

      <div
        className={cn(
          "fixed right-0 top-0 h-full w-full sm:w-[420px] glass z-50 flex flex-col transition-transform duration-300 rounded-l-3xl",
          open ? "translate-x-0" : "translate-x-full"
        )}
      >
        {/* Header */}
        <div className="p-4 border-b border-white/20">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#E23744] to-[#F97316] flex items-center justify-center">
                <span className="text-white text-xs font-bold">AI</span>
              </div>
              <span className="font-bold text-[#1C1C1C]">Social Watch AI</span>
            </div>
            <Button variant="ghost" size="icon" onClick={onClose} className="rounded-xl">
              <X className="h-5 w-5" />
            </Button>
          </div>

          {/* DB Toggle */}
          <div className="flex items-center gap-2 text-sm">
            <span className="text-[#9C9C9C]">Database:</span>
            {(["classified", "raw"] as const).map((db) => (
              <button
                key={db}
                onClick={() => setDatabase(db)}
                className={cn(
                  "flex items-center gap-1 px-3 py-1.5 rounded-full transition-colors",
                  database === db ? "bg-[#FFE5E7] text-[#E23744]" : "text-[#9C9C9C] hover:text-[#1C1C1C]"
                )}
              >
                <span className={cn("w-2 h-2 rounded-full", database === db ? "bg-[#E23744]" : "bg-[#9C9C9C]")} />
                {db === "classified" ? "Classified" : "Raw"}
              </button>
            ))}
          </div>
        </div>

        {/* Suggestion Chips */}
        {messages.length === 0 && (
          <div className="p-4 border-b border-white/20">
            <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-hide">
              {suggestionChips.map((chip) => (
                <button
                  key={chip}
                  onClick={() => sendMessage(chip)}
                  className="flex-shrink-0 px-3 py-1.5 text-sm rounded-full bg-white/50 text-[#1C1C1C] hover:bg-white/80 transition-colors border border-white/40 whitespace-nowrap"
                >
                  {chip}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Messages */}
        <ScrollArea className="flex-1 p-4">
          <div className="space-y-4" ref={scrollRef}>
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={cn("flex flex-col", msg.role === "user" ? "items-end" : "items-start")}
              >
                {msg.role === "user" ? (
                  <>
                    <span className="text-xs text-[#9C9C9C] mb-1">YOU {msg.time}</span>
                    <div className="bg-[#E23744] text-white px-4 py-2 rounded-2xl rounded-tr-sm max-w-[85%]">
                      <p className="text-sm">{msg.content}</p>
                    </div>
                  </>
                ) : (
                  <>
                    <span className="text-xs text-[#9C9C9C] mb-1">AI {msg.time}</span>
                    <div className="bg-white px-4 py-3 rounded-2xl rounded-tl-sm max-w-[85%] shadow-sm">
                      {msg.isLoading ? (
                        <Loader2 className="h-4 w-4 animate-spin text-[#9C9C9C]" />
                      ) : msg.slackPreview ? (
                        <div>
                          <p className="text-xs text-[#9C9C9C] mb-2">SLACK PREVIEW</p>
                          <div className="bg-[#2D2D2D] rounded-lg p-3 text-white">
                            <p className="font-bold text-sm mb-1">{msg.slackPreview.title}</p>
                            <p className="text-xs text-[#9C9C9C] mb-2">{msg.slackPreview.content}</p>
                            <p className="text-xs text-[#3B82F6]">→ {msg.slackPreview.channel}</p>
                          </div>
                          {msg.slackPreview.confirmed ? (
                            <p className="text-xs text-[#1BA672] mt-2">✅ Sent to {msg.slackPreview.channel}</p>
                          ) : (
                            <div className="flex gap-2 mt-3">
                              <Button
                                size="sm"
                                className="bg-[#1BA672] hover:bg-[#1BA672]/90 rounded-lg text-xs"
                                onClick={() => confirmSlack(msg.id, msg.slackPreview!)}
                                disabled={sendSlack.isPending}
                              >
                                ✓ Confirm Send
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="rounded-lg text-xs text-[#9C9C9C]"
                                onClick={() => setMessages((prev) => prev.filter((m) => m.id !== msg.id))}
                              >
                                ✕ Cancel
                              </Button>
                            </div>
                          )}
                        </div>
                      ) : (
                        <p className="text-sm text-[#1C1C1C] whitespace-pre-line">{msg.content}</p>
                      )}
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>
        </ScrollArea>

        {/* Input */}
        <div className="p-4 border-t border-white/20">
          <div className="flex gap-2">
            <Input
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(input) } }}
              placeholder="Type your question..."
              className="flex-1 bg-white/50 border-white/40 rounded-xl"
              disabled={isLoading}
            />
            <Button
              className="bg-[#E23744] hover:bg-[#B81F2C] rounded-xl"
              onClick={() => sendMessage(input)}
              disabled={isLoading || !input.trim()}
            >
              <Send className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>
    </>
  )
}
