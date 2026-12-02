"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export default function AdminNav({ items }: { items: { href: string; label: string }[] }) {
  const path = usePathname();
  return (
    <nav aria-label="后台功能" className="flex flex-wrap gap-1 lg:flex-col">
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          aria-current={path === item.href ? "page" : undefined}
          className={`rounded-md px-3 py-2.5 text-sm ${path === item.href ? "bg-[#FFEDEB] font-semibold text-[#BF0029]" : "text-neutral-600 hover:bg-neutral-100"}`}
        >
          {item.label}
        </Link>
      ))}
    </nav>
  );
}
