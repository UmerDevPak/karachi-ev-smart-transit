import React, { Suspense } from "react";
import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { AuthProvider } from "@/context/AuthContext";
import JudgeRoleSwitcher from "@/components/ui/JudgeRoleSwitcher";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "CodeStorm BRT Karachi | Peoples Bus EV Transit OS",
  description:
    "Real-time Karachi Peoples Bus EV-1 & EV-3 fleet telemetry, Breeze Card Bridge POS, Mehran Depot Solar/KE Grid simulator, and Vertex AI Commute Copilot.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} dark min-h-[100dvh] overflow-x-hidden antialiased`}
    >
      <body className="min-h-[100dvh] w-full overflow-x-hidden flex flex-col bg-slate-950 text-slate-100 selection:bg-emerald-500/30 selection:text-emerald-200">
        <AuthProvider>
          <div className="flex-1 w-full overflow-x-hidden pb-28 md:pb-28">
            {children}
          </div>
          <Suspense fallback={null}>
            <JudgeRoleSwitcher />
          </Suspense>
        </AuthProvider>
      </body>
    </html>
  );
}
