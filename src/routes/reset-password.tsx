import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { ArrowLeft, MailCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Logo } from "@/components/logo";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Recuperar senha — RemoteControl" },
      { name: "description", content: "Receba um link para redefinir a senha da sua conta." },
      { property: "og:title", content: "Recuperar senha — RemoteControl" },
      {
        property: "og:description",
        content: "Receba um link para redefinir a senha da sua conta.",
      },
    ],
  }),
  component: ResetPassword,
});

function ResetPassword() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/update-password`,
    });
    setBusy(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    setSent(true);
  }

  return (
    <div className="grid-bg grid min-h-screen place-items-center px-4">
      <div className="fade-up w-full max-w-sm rounded-2xl border bg-card/80 p-8 backdrop-blur">
        <Link
          to="/auth"
          className="mb-6 inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-3.5" /> Voltar para o login
        </Link>
        <Logo />
        <h1 className="mt-6 text-2xl font-semibold">Recuperar senha</h1>

        {sent ? (
          <div className="mt-6 space-y-3 text-sm">
            <MailCheck className="size-8 text-success" />
            <p className="font-medium">Verifique seu e-mail</p>
            <p className="text-muted-foreground">
              Enviamos um link de redefinição para <b>{email}</b>. O link expira em alguns minutos.
            </p>
            <Button variant="outline" className="w-full" onClick={() => setSent(false)}>
              Usar outro e-mail
            </Button>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-6 space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="email">E-mail da conta</Label>
              <Input
                id="email"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                autoComplete="email"
                required
              />
            </div>
            <Button type="submit" variant="glow" className="w-full" disabled={busy}>
              Enviar link de recuperação
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}
