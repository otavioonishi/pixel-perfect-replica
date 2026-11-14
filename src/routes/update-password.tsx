import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { KeyRound } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Logo } from "@/components/logo";

export const Route = createFileRoute("/update-password")({
  head: () => ({
    meta: [
      { title: "Nova senha — RemoteControl" },
      { name: "description", content: "Defina uma nova senha para sua conta." },
      { property: "og:title", content: "Nova senha — RemoteControl" },
      { property: "og:description", content: "Defina uma nova senha para sua conta." },
    ],
  }),
  component: UpdatePassword,
});

function UpdatePassword() {
  const nav = useNavigate();
  const [checking, setChecking] = useState(true);
  const [ready, setReady] = useState(false);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let mounted = true;

    void supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      setReady(Boolean(data.session));
      setChecking(false);
    });

    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (!mounted) return;
      if (event === "PASSWORD_RECOVERY" || session) {
        setReady(true);
        setChecking(false);
      }
    });

    return () => {
      mounted = false;
      data.subscription.unsubscribe();
    };
  }, []);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (password !== confirm) {
      toast.error("As senhas não conferem.");
      return;
    }
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Senha atualizada. Você já está conectado.");
    nav({ to: "/dashboard" });
  }

  return (
    <div className="grid-bg grid min-h-screen place-items-center px-4">
      <div className="fade-up w-full max-w-sm rounded-2xl border bg-card/80 p-8 backdrop-blur">
        <Logo />
        <h1 className="mt-6 text-2xl font-semibold">Definir nova senha</h1>

        {checking ? (
          <p className="mt-6 text-sm text-muted-foreground">Validando o link…</p>
        ) : ready ? (
          <form onSubmit={submit} className="mt-6 space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="password">Nova senha</Label>
              <Input
                id="password"
                type="password"
                minLength={8}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="new-password"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="confirm">Confirmar senha</Label>
              <Input
                id="confirm"
                type="password"
                minLength={8}
                value={confirm}
                onChange={(event) => setConfirm(event.target.value)}
                autoComplete="new-password"
                required
              />
            </div>
            <Button type="submit" variant="glow" className="w-full" disabled={busy}>
              <KeyRound /> Salvar nova senha
            </Button>
          </form>
        ) : (
          <div className="mt-6 space-y-3 text-sm">
            <p className="text-muted-foreground">
              Este link de recuperação é inválido ou expirou. Solicite um novo para continuar.
            </p>
            <Button asChild variant="outline" className="w-full">
              <Link to="/reset-password">Solicitar novo link</Link>
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
