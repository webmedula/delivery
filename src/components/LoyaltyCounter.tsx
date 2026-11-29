"use client";

import { useActionState, useTransition, useState } from "react";
import { markNoticeSent, registerAtCounter } from "@/app/painel/fidelidade/actions";

/** Cadastro rápido no balcão (nome, WhatsApp, aniversário) já com o primeiro selo. */
export function RegisterAtCounterForm({ initialPhone = "" }: { initialPhone?: string }) {
  const [state, action, pending] = useActionState(registerAtCounter, undefined);
  return (
    <form action={action} className="card space-y-3">
      <h2 className="font-semibold">Cadastrar cliente no balcão</h2>
      <p className="text-sm text-stone-600">Para quem não quer ler o QR. Se o WhatsApp já tiver cartão, abrimos o cartão dele.</p>
      <div className="grid gap-2 sm:grid-cols-2">
        <div><label className="label" htmlFor="reg-name">Nome</label><input id="reg-name" name="name" className="input" required autoComplete="off" /></div>
        <div><label className="label" htmlFor="reg-phone">WhatsApp com DDD</label><input id="reg-phone" name="phone" defaultValue={initialPhone} className="input" inputMode="tel" required autoComplete="off" /></div>
      </div>
      <div className="max-w-[12rem]"><label className="label" htmlFor="reg-bday">Aniversário (opcional)</label><input id="reg-bday" name="birthday" placeholder="dia/mês, ex.: 15/03" className="input" inputMode="numeric" /></div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="firstStamp" defaultChecked /> Já dar o primeiro selo (compra de agora)</label>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="marketingOptIn" defaultChecked /> O cliente aceita receber avisos do cartão e promoções no WhatsApp</label>
      {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
      <button className="btn" disabled={pending}>{pending ? "Salvando..." : "Cadastrar"}</button>
    </form>
  );
}

/** Abre o WhatsApp com o aviso pronto e tira o aviso da lista. */
export function NoticeLink({ href, customerId, kind }: { href: string; customerId: string; kind: "birthday" | "nearReward" | "rewardReady" }) {
  const [pending, start] = useTransition();
  const [sent, setSent] = useState(false);
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      onClick={() => { setSent(true); start(() => markNoticeSent(customerId, kind)); }}
      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium ${sent ? "bg-stone-100 text-stone-500" : "bg-green-600 text-white hover:bg-green-700"}`}
    >
      {sent || pending ? "Enviado ✓" : "Mandar no WhatsApp"}
    </a>
  );
}
