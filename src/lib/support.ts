// WhatsApp do suporte da WebTenda (empresa WebMedula). Dá para trocar sem mexer no código com SUPPORT_WHATSAPP.
// Não use o telefone pessoal do João aqui.
export const SUPPORT_WHATSAPP = (process.env.SUPPORT_WHATSAPP || "5562985119413").replace(/\D/g, "");

export function supportWhatsappLink(text: string): string {
  return `https://wa.me/${SUPPORT_WHATSAPP}?text=${encodeURIComponent(text)}`;
}
