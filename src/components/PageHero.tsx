import { fitWords } from "@/lib/fit";
import { Lanes } from "./Lanes";

/** Inner-page title: the same blue stage and lanes as the home page, so every
    section feels part of one site. Children (search, badges) sit under the intro. */
export function PageHero({ title, intro, kicker, children }: {
  title: string;
  intro?: string;
  kicker?: string;
  children?: React.ReactNode;
}) {
  return (
    <section className="relative overflow-hidden bg-brand text-white">
      <Lanes className="inset-y-0 -right-24 w-[24rem] max-lg:opacity-50 lg:-right-10 lg:w-[38rem]" />
      <div className="rise relative mx-auto max-w-6xl px-4 pt-10 pb-12 sm:px-6 sm:pt-16 sm:pb-16">
        {kicker && (
          <p className="mb-3 font-semibold text-gold">{kicker}</p>
        )}
        <div className="@container max-w-4xl lg:max-w-[39rem]">
          <h1 style={fitWords(title)} className="display fit-words text-[length:min(2.25rem,var(--fit))] text-balance sm:text-[length:min(3rem,var(--fit))] lg:text-[length:min(3.6rem,var(--fit))] ta:text-[1.75rem] sm:ta:text-4xl lg:ta:text-5xl">{title}</h1>
        </div>
        {intro && <p className="mt-3 max-w-2xl lg:max-w-xl leading-relaxed text-white/85 text-pretty sm:text-lg">{intro}</p>}
        {children && <div className="mt-8">{children}</div>}
      </div>
    </section>
  );
}

export function Container({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`mx-auto w-full max-w-6xl px-4 sm:px-6 ${className}`}>{children}</div>;
}

export function SectionHeading({ title, kicker, intro, action, tone = "light" }: {
  title: string;
  kicker?: string;
  intro?: string;
  action?: React.ReactNode;
  tone?: "light" | "dark";
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div className="max-w-2xl">
        <p className={`label mb-3 ${tone === "dark" ? "text-white" : "text-ink"}`}>{kicker ?? title}</p>
        {kicker && <h2 className={`display text-3xl sm:text-4xl ${tone === "dark" ? "text-white" : "text-ink"}`}>{title}</h2>}
        {intro && <p className={`mt-2 max-w-xl text-pretty ${tone === "dark" ? "text-white/70" : "text-muted"}`}>{intro}</p>}
      </div>
      {action}
    </div>
  );
}
