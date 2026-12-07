import { Link } from "wouter";
import { usePageMeta } from "@/lib/format";
import { Wordmark } from "@/components/site-shell";

export default function NotFound() {
  usePageMeta("Not found", "This page does not exist.");
  return (
    <div className="relative grid min-h-[100dvh] place-items-center overflow-hidden maghrib px-5 text-[hsl(38_40%_94%)]">
      <div className="absolute inset-0 girih opacity-40" />
      <div className="relative max-w-lg text-center">
        <Wordmark light className="justify-center" />
        <svg viewBox="0 0 200 120" className="mx-auto mt-12 h-32 w-56" fill="none" stroke="hsl(36 74% 65%)" strokeWidth="1.2">
          <path d="M20 118V60a80 56 0 0 1 160 0v58" />
          <path d="M60 118V72a40 32 0 0 1 80 0v46" strokeDasharray="4 4" />
          <circle cx="100" cy="30" r="3" fill="hsl(36 74% 65%)" className="lamp" />
        </svg>
        <div className="eyebrow mt-8 text-amber-200/70">404</div>
        <h1 className="mt-3 text-5xl font-light">This doorway leads nowhere.</h1>
        <p className="mt-4 text-white/70">The page may have moved, or the link was mistyped. The main hall is still open.</p>
        <Link href="/" data-testid="link-404-home" className="mt-8 inline-block rounded-full bg-[hsl(38_60%_90%)] px-6 py-3 font-semibold text-[hsl(218_50%_12%)]">Return home</Link>
      </div>
    </div>
  );
}
