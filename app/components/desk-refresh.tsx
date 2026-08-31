"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

export function DeskRefresh({ paused = false }: { paused?: boolean }) {
  const router = useRouter();

  useEffect(() => {
    if (paused) {
      return;
    }
    const timer = window.setInterval(() => {
      router.refresh();
    }, 10_000);
    return () => window.clearInterval(timer);
  }, [paused, router]);

  return null;
}
