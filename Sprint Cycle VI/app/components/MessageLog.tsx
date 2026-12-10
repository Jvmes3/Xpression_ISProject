"use client";

import { useEffect, useRef } from "react";

export function MessageLog({ count, children }: { count: number; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = ref.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [count]);
  return (
    <div className="ig-log" ref={ref}>
      {children}
    </div>
  );
}
