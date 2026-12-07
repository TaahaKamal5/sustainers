import { AnimatePresence, motion } from "framer-motion";
import type { PublicDonation } from "@workspace/api-client-react";
import { cn } from "@/lib/utils";
import { money, timeAgo } from "@/lib/format";
import { EmptyState, Sk } from "@/components/bits";

export function DonorFeed({ items, loading, dark, limit = 8 }: { items?: PublicDonation[]; loading?: boolean; dark?: boolean; limit?: number }) {
  if (loading) return <div className="space-y-2">{Array.from({ length: 4 }).map((_, i) => <Sk key={i} className="h-16" />)}</div>;
  if (!items?.length) return <EmptyState title="The first gift is waiting" detail="When someone gives, their first name (or Anonymous) will appear here." />;
  return (
    <ul className="space-y-2" data-testid="list-donor-feed">
      <AnimatePresence initial={false}>
        {items.slice(0, limit).map((d) => (
          <motion.li
            key={d.id}
            layout
            initial={{ opacity: 0, y: -16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.6, ease: [0.2, 0.7, 0.2, 1] }}
            className={cn("flex items-center gap-4 rounded-2xl border px-4 py-3", dark ? "border-white/10 bg-white/5" : "bg-card")}
          >
            <div className={cn("grid h-10 w-10 shrink-0 place-items-center rounded-full font-display text-lg", dark ? "bg-amber-200/15 text-amber-200" : "bg-primary/10 text-primary")}>
              {d.displayName.charAt(0)}
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm">
                <b className="font-semibold">{d.displayName}</b>
                <span className={dark ? "text-white/60" : "text-muted-foreground"}> sustained </span>
                <span className="font-medium">{d.missionTitle}</span>
              </div>
              {d.message && <div className={cn("truncate text-xs italic", dark ? "text-white/50" : "text-muted-foreground")}>"{d.message}"</div>}
            </div>
            <div className="text-right">
              <div className="font-semibold tabular-nums">{money(d.amountCents)}{d.frequency === "monthly" && <span className="text-xs font-normal opacity-60">/mo</span>}</div>
              <div className={cn("text-[11px]", dark ? "text-white/40" : "text-muted-foreground")}>{timeAgo(d.createdAt)}</div>
            </div>
          </motion.li>
        ))}
      </AnimatePresence>
    </ul>
  );
}
