"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/AuthProvider";

export default function HomePage() {
  const { isLoading, session } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (isLoading) return;
    router.replace(session ? "/dashboard" : "/login");
  }, [isLoading, session, router]);

  return (
    <div className="grid min-h-screen place-items-center bg-white text-brand font-extrabold tracking-[1.5px]">
      GORESQ M&apos;LANG
    </div>
  );
}
