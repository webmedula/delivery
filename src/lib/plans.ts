// Quais planos cada tipo de loja pode assinar. O plano "fidelidade" é só do cartão fidelidade
// (tipo LOYALTY, sem cardápio); as outras lojas veem os planos completos.

import type { BusinessType } from "@prisma/client";

export const LOYALTY_PLAN_CODE = "fidelidade";

export function planAllowedFor(type: BusinessType, planCode: string): boolean {
  return type === "LOYALTY" ? planCode === LOYALTY_PLAN_CODE : planCode !== LOYALTY_PLAN_CODE;
}

export function plansFor<P extends { code: string }>(type: BusinessType, plans: P[]): P[] {
  return plans.filter((p) => planAllowedFor(type, p.code));
}
