import Link from "next/link";
import { supportWhatsappLink } from "@/lib/support";

// O sistema ainda não manda e-mail: a senha nova é gerada pelo suporte (Administração > loja > Redefinir senha)
// e enviada pelo WhatsApp. Quem criou a conta com o Google entra direto pelo botão do Google.
export default function ForgotPasswordPage() {
  return (
    <>
      <h1 className="text-lg font-semibold">Esqueceu a senha?</h1>
      <div className="mt-3 space-y-3 text-sm text-stone-700">
        <p>
          <strong>Criou a conta com o Google?</strong> Volte e use o botão <em>Continuar com Google</em>, sem senha.
        </p>
        <p>
          <strong>Usou e-mail e senha?</strong> Chame o suporte da WebTenda no WhatsApp com o e-mail da conta. A gente confere
          que é você e manda uma senha nova na hora, em horário comercial.
        </p>
      </div>
      <a
        href={supportWhatsappLink("Oi! Esqueci a senha do painel da WebTenda. O e-mail da minha conta é: ")}
        target="_blank"
        rel="noopener"
        className="btn mt-4 w-full bg-[#1f9d55]! hover:bg-[#188a49]!"
      >
        Pedir senha nova no WhatsApp
      </a>
      <p className="mt-4 text-center text-sm text-stone-600">
        <Link href="/entrar" className="font-medium text-brand-700">Voltar para entrar</Link>
      </p>
    </>
  );
}
