"use client";


import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import {
  LayoutDashboard,
  PlayCircle,
  BarChart3,
} from "lucide-react";

const navigation = [
  { name: "MED315 Smoke", href: "/", icon: LayoutDashboard },
  { name: "Control Center", href: "/control-center", icon: PlayCircle },
  { name: "Batch Stability", href: "/control-center/batch-stability", icon: BarChart3 },
  { name: "Batch Execution", href: "/control-center/batch-execution", icon: PlayCircle },
];

export function Sidebar() {
  const pathname = usePathname();

  return (
    <div className="w-full shrink-0 border-b bg-card md:flex md:h-full md:w-64 md:flex-col md:border-b-0 md:border-r">
      <div className="flex h-14 items-center border-b px-4 md:h-16 md:px-6">
        <h1 className="text-xl font-bold">MED315 Web QA</h1>
      </div>
      <nav className="flex gap-1 overflow-x-auto p-2 md:flex-1 md:flex-col md:space-y-1 md:overflow-visible md:p-4">
        {navigation.map((item) => {
          const isActive = pathname === item.href;
          return (
            <Link
              key={item.name}
              href={item.href}
              className={cn(
                "flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors md:gap-3",
                isActive
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
              )}
            >
              <item.icon className="h-5 w-5" />
              {item.name}
            </Link>
          );
        })}
      </nav>
      <div className="hidden border-t p-4 md:block">
        <div className="text-xs text-muted-foreground">
          Web smoke dashboard
        </div>
      </div>
    </div>
  );
}
