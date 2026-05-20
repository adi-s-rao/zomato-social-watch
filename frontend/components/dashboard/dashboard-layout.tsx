"use client"

import { useState, type ReactNode } from "react"
import { Sidebar } from "./sidebar"
import { TopBar } from "./top-bar"
import { ChatbotPanel } from "./chatbot-panel"
import { ActionLogPanel } from "./action-log-panel"

interface DashboardLayoutProps {
  children: ReactNode
}

export function DashboardLayout({ children }: DashboardLayoutProps) {
  const [chatOpen, setChatOpen] = useState(false)
  const [actionLogOpen, setActionLogOpen] = useState(false)

  return (
    <div className="min-h-screen bg-background">
      <Sidebar onChatOpen={() => setChatOpen(true)} />
      <TopBar />
      
      {/* Main Content */}
      <main className="lg:ml-[220px] pt-20 pb-20 lg:pb-6 px-4 lg:px-6">
        {children}
      </main>

      {/* Chatbot Panel */}
      <ChatbotPanel open={chatOpen} onClose={() => setChatOpen(false)} />

      {/* Action Log Panel */}
      <ActionLogPanel open={actionLogOpen} onClose={() => setActionLogOpen(false)} />
    </div>
  )
}
