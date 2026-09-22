"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

export function DeskRefresh({ paused = false }: { paused?: boolean }) {
  const router = useRouter();

  useEffect(() => {
    if (paused) {
      return;
    }
    const refreshVisible = () => {
      if (!document.hidden) router.refresh();
    };
    const timer = window.setInterval(refreshVisible, 10_000);
    document.addEventListener("visibilitychange", refreshVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refreshVisible);
    };
  }, [paused, router]);

  return null;
}
