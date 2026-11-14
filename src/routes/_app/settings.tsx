import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { LogOut, Save, ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { PageHeader, Panel } from "@/components/page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";

export const Route = createFileRoute("/_app/settings")({
  head: () => ({
    meta: [
      { title: "Configurações — RemoteControl" },
      { name: "description", content: "Gerencie seu perfil, senha e dispositivos conectados." },
      { property: "og:title", content: "Configurações — RemoteControl" },
      {
        property: "og:description",
        content: "Gerencie seu perfil, senha e dispositivos conectados.",
      },
    ],
  }),
  component: Settings,
});

function Settings() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [savingName, setSavingName] = useState(false);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);

  const { data: profile, isPending } = useQuery({
    queryKey: ["profile", user?.id],
    enabled: Boolean(user),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", user!.id)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  useEffect(() => {
    if (profile) setName(profile.display_name ?? "");
  }, [profile]);

  async function saveName(event: React.FormEvent) {
    event.preventDefault();
    if (!user) return;
    setSavingName(true);
    const { error } = await supabase
      .from("profiles")
      .update({ display_name: name.trim() || null })
      .eq("id", user.id);
    setSavingName(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Perfil atualizado");
    await queryClient.invalidateQueries({ queryKey: ["profile", user.id] });
  }

  async function savePassword(event: React.FormEvent) {
    event.preventDefault();
    if (password !== confirm) {
      toast.error("As senhas não conferem.");
      return;
    }
    setSavingPassword(true);
    const { error } = await supabase.auth.updateUser({ password });
    setSavingPassword(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    setPassword("");
    setConfirm("");
    toast.success("Senha atualizada");
  }

  async function signOutEverywhere() {
    const { error } = await supabase.auth.signOut({ scope: "global" });
    if (error) toast.error(error.message);
  }

  return (
    <>
      <PageHeader title="Configurações" sub="Perfil, segurança e sessões da sua conta." />

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel className="p-6">
          <h2 className="font-medium">Perfil</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            O nome aparece nas solicitações enviadas aos proprietários de dispositivos.
          </p>
          {isPending ? (
            <Skeleton className="mt-5 h-24 w-full" />
          ) : (
            <form onSubmit={saveName} className="mt-5 space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="display-name">Nome de exibição</Label>
                <Input
                  id="display-name"
                  value={name}
                  maxLength={60}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="Como você quer ser chamado"
                />
              </div>
              <div className="space-y-1.5">
                <Label>E-mail</Label>
                <Input value={user?.email ?? ""} disabled />
              </div>
              <Button type="submit" disabled={savingName}>
                <Save /> Salvar perfil
              </Button>
            </form>
          )}
        </Panel>

        <Panel className="p-6">
          <h2 className="font-medium">Segurança</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Use uma senha com pelo menos 8 caracteres que você não use em outros sites.
          </p>
          <form onSubmit={savePassword} className="mt-5 space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="new-password">Nova senha</Label>
              <Input
                id="new-password"
                type="password"
                minLength={8}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="new-password"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="confirm-password">Confirmar nova senha</Label>
              <Input
                id="confirm-password"
                type="password"
                minLength={8}
                value={confirm}
                onChange={(event) => setConfirm(event.target.value)}
                autoComplete="new-password"
                required
              />
            </div>
            <Button type="submit" variant="outline" disabled={savingPassword}>
              <ShieldCheck /> Alterar senha
            </Button>
          </form>
        </Panel>
      </div>

      <Panel className="mt-6 flex flex-wrap items-center justify-between gap-4 p-6">
        <div>
          <h2 className="font-medium">Encerrar todas as sessões</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Desconecta este e todos os outros navegadores nos quais você entrou.
          </p>
        </div>
        <Button variant="destructive" onClick={() => void signOutEverywhere()}>
          <LogOut /> Sair de todos os dispositivos
        </Button>
      </Panel>
    </>
  );
}
