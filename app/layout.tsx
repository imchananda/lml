import type { Metadata } from "next"
import { Noto_Sans_Thai, Inter } from "next/font/google"
import "./globals.css"
import { TopBar } from "@/components/layout/TopBar"
import { MobileBottomNav } from "@/components/layout/MobileBottomNav"
import { ThemeProvider } from "@/components/theme-provider"
import { ThemeWrapper } from "@/components/layout/ThemeWrapper"
import { Toaster } from "@/components/ui/sonner"
import { AppLockProvider } from "@/components/auth/AppLockProvider"

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" })
const notoSansThai = Noto_Sans_Thai({
  subsets: ["thai", "latin"],
  weight: ["300", "400", "500", "600", "700"],
  variable: "--font-noto-sans-thai",
})

export const metadata: Metadata = {
  title: "LiveMyLife — Premium Personal Life Hub",
  description: "Manage your Finance, Health, Study, and Todo list all in one place.",
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="th" suppressHydrationWarning className={`${inter.variable} ${notoSansThai.variable}`}>
      <body className="font-sans antialiased">
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          <ThemeWrapper>
            <AppLockProvider>
              <div className="flex w-full flex-1 flex-col overflow-hidden relative">
                <TopBar />
                <main className="flex-1 overflow-y-auto px-3.5 py-4 pb-28 sm:px-6 md:p-8 md:pb-8 z-10">
                  {children}
                </main>
                <MobileBottomNav />
              </div>
            </AppLockProvider>
          </ThemeWrapper>
          <Toaster richColors position="top-right" />
        </ThemeProvider>
      </body>
    </html>
  )
}
