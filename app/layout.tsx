import React, { Suspense } from "react";
import type { Metadata } from "next";
import { JetBrains_Mono, Noto_Nastaliq_Urdu, Space_Grotesk } from "next/font/google";
import "./globals.css";
import { AuthProvider } from "@/context/AuthContext";
import JudgeRoleSwitcher from "@/components/ui/JudgeRoleSwitcher";

const spaceGrotesk = Space_Grotesk({
  variable: "--font-space-grotesk",
  subsets: ["latin"],
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
});

const urdu = Noto_Nastaliq_Urdu({
  variable: "--font-urdu-face",
  weight: ["400", "700"],
  subsets: ["arabic"],
});

export const metadata: Metadata = {
  title: "Karachi BRT | Peoples Bus EV live tracker",
  description:
    "Plan trips across Karachi's EV-1, EV-3, Red Line and Green Line buses, with live tracking, fares, Breeze Card ticketing, depot power status and a Roman Urdu commute assistant for Karachi.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${spaceGrotesk.variable} ${jetbrainsMono.variable} ${urdu.variable} overflow-x-hidden antialiased`}
    >
      <body className="flex min-h-[100dvh] w-full flex-col overflow-x-hidden bg-paper font-sans text-ink">
        <AuthProvider>
          <Suspense fallback={null}>
            <JudgeRoleSwitcher />
          </Suspense>
          <div className="w-full flex-1 pb-10">{children}</div>
        </AuthProvider>
      </body>
    </html>
  );
}
