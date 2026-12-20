import { InfoPageView, infoPageMeta } from "@/components/InfoPageView";
import { ABOUT_STATEMENTS } from "@/content";
import { pageLang, type LangParams } from "@/lib/page";

export async function generateMetadata({ params }: LangParams) {
  const { lang } = await pageLang(params);
  return infoPageMeta(lang, "about", "/about");
}

export default async function Page({ params }: LangParams) {
  const { lang } = await pageLang(params);
  return (
    <InfoPageView lang={lang} page="about" lead={
      <div className="mb-12 grid gap-4 sm:gap-6 md:grid-cols-2">
        {ABOUT_STATEMENTS.map((s) => (
          // an odd last card (the goal) spans the full row
          <section key={s.heading.en} className="rounded-[1.75rem] bg-sand p-6 sm:p-8 md:last:odd:col-span-2">
            <h2 className="mb-3 text-2xl font-bold text-ink sm:text-3xl">{s.heading[lang]}</h2>
            <p className="text-lg leading-relaxed text-ink/85">{s.body[lang]}</p>
          </section>
        ))}
      </div>
    } />
  );
}
