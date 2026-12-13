import Link from "next/link";
import type { OnboardingStep } from "@/lib/onboarding";
import { CopyLink } from "./CopyLink";
import { supportWhatsappLink } from "@/lib/support";

/**
 * "Primeiros passos" no topo do painel durante a montagem da loja.
 * Some sozinho quando todos os passos estão feitos.
 */
export function OnboardingCard({ steps, menuUrl, storeName, catalogLower }: { steps: OnboardingStep[]; menuUrl: string; storeName: string; catalogLower: string }) {
  const done = steps.filter((s) => s.done).length;
  if (done === steps.length) return null;
  const next = steps.find((s) => !s.done)!;
  return (
    <section className="card border-2 border-brand-200 space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold">Deixe sua loja pronta para vender</h2>
          <p className="text-sm text-stone-600">{done} de {steps.length} passos feitos. Leva uns 15 minutos.</p>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-stone-100 sm:w-48" aria-hidden>
          <div className="h-full rounded-full bg-brand-500" style={{ width: `${Math.round((done / steps.length) * 100)}%` }} />
        </div>
      </div>
      <ol className="space-y-2">
        {steps.map((s, i) => {
          const isNext = s === next;
          const body = (
            <>
              <span
                className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${
                  s.done ? "bg-green-600 text-white" : isNext ? "bg-brand-600 text-white" : "bg-stone-200 text-stone-600"
                }`}
              >
                {s.done ? "✓" : i + 1}
              </span>
              <span className="flex-1">
                <span className={`block font-medium ${s.done ? "text-stone-400 line-through" : ""}`}>{s.title}</span>
                {!s.done && <span className="block text-sm text-stone-600">{s.hint}</span>}
              </span>
              {!s.done && <span className={isNext ? "btn shrink-0" : "btn-ghost shrink-0"}>{s.href ? "Fazer" : "Abrir"}</span>}
            </>
          );
          const cls = `flex items-start gap-3 rounded-xl p-2 ${isNext ? "bg-brand-50" : ""} ${s.done ? "" : "hover:bg-stone-50"}`;
          if (s.done) return <li key={s.key} className={cls}>{body}</li>;
          return (
            <li key={s.key}>
              {s.href ? (
                <Link href={s.href} className={cls}>{body}</Link>
              ) : (
                <a href={menuUrl} target="_blank" rel="noopener" className={cls}>{body}</a>
              )}
            </li>
          );
        })}
      </ol>
      <CopyLink url={menuUrl} label={`Link do ${catalogLower} para mandar aos clientes`} />
      <p className="text-sm text-stone-600">
        Sem tempo para montar?{" "}
        <a
          href={supportWhatsappLink(`Oi! Criei a loja ${storeName} na WebTenda e queria ajuda para montar o ${catalogLower}.`)}
          target="_blank"
          rel="noopener"
          className="font-medium text-brand-700 underline"
        >
          Mande uma foto do seu {catalogLower} no WhatsApp
        </a>{" "}
        que a gente monta para você.
      </p>
    </section>
  );
}
