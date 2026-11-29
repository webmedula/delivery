"use client";

import { useActionState, useState } from "react";
import { joinLoyalty } from "@/app/loja/[slug]/loyalty-actions";
import { CustomerLoginForm } from "./CustomerAccount";

/** Cadastro rápido do cliente no cartão fidelidade, com a opção de entrar num cartão que já existe. */
export function LoyaltyJoin({ slug, storeWhatsapp }: { slug: string; storeWhatsapp: string | null }) {
  const [state, action, pending] = useActionState(joinLoyalty, undefined);
  const [login, setLogin] = useState(false);
  const showLogin = login || !!state?.existing;
  return (
    <div className="space-y-4">
      <form action={action} className="card space-y-3">
        <input type="hidden" name="slug" value={slug} />
        <h2 className="text-lg font-semibold">Pegue seu cartão</h2>
        <p className="text-sm text-stone-600">Leva 10 segundos. Sem senha e sem baixar nada.</p>
        <div><label className="label" htmlFor="join-name">Seu nome</label><input id="join-name" name="name" className="input" autoComplete="name" required /></div>
        <div><label className="label" htmlFor="join-phone">WhatsApp com DDD</label><input id="join-phone" name="phone" className="input" inputMode="tel" autoComplete="tel" required /></div>
        <div>
          <label className="label" htmlFor="join-bday">Aniversário (opcional)</label>
          <input id="join-bday" name="birthday" placeholder="dia/mês, ex.: 15/03" className="input" inputMode="numeric" />
          <p className="mt-1 text-xs text-stone-500">Para a loja lembrar de você no seu dia.</p>
        </div>
        <label className="flex items-start gap-2 text-sm text-stone-700">
          <input type="checkbox" name="marketingOptIn" defaultChecked className="mt-0.5" />
          <span>Quero receber pelo WhatsApp os avisos do meu cartão e as promoções da loja</span>
        </label>
        {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
        <button className="btn w-full py-3 text-base" disabled={pending}>{pending ? "Criando..." : "Criar meu cartão"}</button>
      </form>
      {showLogin ? (
        <CustomerLoginForm slug={slug} storeWhatsapp={storeWhatsapp} title="Entrar no meu cartão" />
      ) : (
        <button type="button" onClick={() => setLogin(true)} className="block w-full text-center text-sm text-brand-700 underline">
          Já tenho cartão e troquei de celular
        </button>
      )}
    </div>
  );
}
