import React, { Suspense } from "react";
import type { Metadata } from "next";
import { Barlow, Barlow_Semi_Condensed, Noto_Nastaliq_Urdu } from "next/font/google";
import "./globals.css";
import { AuthProvider } from "@/context/AuthContext";
import JudgeRoleSwitcher from "@/components/ui/JudgeRoleSwitcher";

const barlow = Barlow({
  variable: "--font-barlow",
  weight: ["400", "500", "600", "700"],
  subsets: ["latin"],
});

const barlowCondensed = Barlow_Semi_Condensed({
  variable: "--font-barlow-condensed",
  weight: ["600", "700"],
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
    "Live Peoples Bus EV-1 and EV-3 tracking, fares, Breeze Card ticketing, depot power status and a Roman Urdu commute assistant for Karachi.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${barlow.variable} ${barlowCondensed.variable} ${urdu.variable} overflow-x-hidden antialiased`}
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
