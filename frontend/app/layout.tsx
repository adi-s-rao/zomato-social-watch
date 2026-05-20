import type { Metadata, Viewport } from "next"
import { Inter, JetBrains_Mono } from "next/font/google"
import { Analytics } from "@vercel/analytics/next"
import { Toaster } from "@/components/ui/sonner"
import { Providers } from "./providers"
import "./globals.css"

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
})

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains",
})

export const metadata: Metadata = {
  title: "Zomato Social Watch",
  description: "Social media monitoring and crisis detection dashboard for Zomato",
}

export const viewport: Viewport = {
  themeColor: "#E23744",
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en" className={`${inter.variable} ${jetbrainsMono.variable}`}>
      <body className="font-sans antialiased bg-background">
        <Providers>
          {children}
          {process.env.NODE_ENV === "production" && <Analytics />}
          <Toaster richColors position="bottom-right" />
        </Providers>
      </body>
    </html>
  )
}
