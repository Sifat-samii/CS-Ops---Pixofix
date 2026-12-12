import type { Metadata } from "next";
import type { ReactNode } from "react";

import { THEME_BOOTSTRAP_SCRIPT } from "../lib/theme/appearance";
import { SIDEBAR_BOOTSTRAP_SCRIPT } from "../lib/theme/sidebar";
import "./globals.css";

export const metadata: Metadata = {
  title: "TUUO CS Ops",
  description: "TUUO customer support operations workspace",
  icons: {
    icon: "/tuuo-logo.png",
    apple: "/tuuo-logo.png",
  },
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html data-theme="dark" lang="en" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `${THEME_BOOTSTRAP_SCRIPT}${SIDEBAR_BOOTSTRAP_SCRIPT}`,
          }}
        />
      </head>
      <body className="antialiased">{children}</body>
    </html>
  );
}
