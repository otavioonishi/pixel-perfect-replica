import { createFileRoute, Link, Outlet, redirect, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  LayoutDashboard,
  MonitorSmartphone,
  PlugZap,
  BellRing,
  ScrollText,
  Blocks,
  Download,
  LogOut,
  Radio,
  Settings,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { pendingRequestsCountQuery } from "@/lib/queries";
import { useRealtimeInvalidate } from "@/lib/remote";
import { Logo } from "@/components/logo";

export const Route = createFileRoute("/_app")({
  beforeLoad: async () => {
    // Runs on the client only: the server has no access to the browser session.
    // Redirecting here avoids rendering the protected shell for logged-out users.
    if (typeof window === "undefined") return;
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session) throw redirect({ to: "/auth" });
  },
  component: AppLayout,
});

const NAV = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/devices", label: "Dispositivos", icon: MonitorSmartphone },
  { to: "/connect", label: "Conexão Remota", icon: PlugZap },
  { to: "/requests", label: "Solicitações", icon: BellRing },
  { to: "/activity", label: "Atividades", icon: ScrollText },
  { to: "/integrations", label: "Integrações", icon: Blocks },
  { to: "/download", label: "Baixar app", icon: Download },
  { to: "/settings", label: "Configurações", icon: Settings },
] as const;

function AppLayout() {
  const { user, loading } = useAuth();
  const nav = useNavigate();
  useEffect(() => {
    if (!loading && !user) nav({ to: "/auth" });
  }, [loading, user, nav]);

  const { data: pending = 0 } = useQuery({
    ...pendingRequestsCountQuery(user?.id ?? ""),
    enabled: !!user,
  });
  const { data: activeCount = 0 } = useQuery({
    queryKey: ["active-sessions-count"],
    enabled: !!user,
    queryFn: async () => {
      const { count } = await supabase
        .from("sessions")
        .select("id", { count: "exact", head: true })
        .eq("status", "active");
      return count ?? 0;
    },
  });
  useRealtimeInvalidate(
    ["session_requests", "sessions"],
    [["pending-count"], ["active-sessions-count"]],
  );

  if (loading || !user) {
    return (
      <div className="grid min-h-screen place-items-center text-muted-foreground">Carregando…</div>
    );
  }

  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-sidebar-border bg-sidebar p-4 md:flex">
        <Logo />
        <nav className="mt-8 flex flex-1 flex-col gap-1">
          {NAV.map((n) => (
            <Link
              key={n.to}
              to={n.to}
              className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-sidebar-foreground/70 transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground"
              activeProps={{ className: "bg-sidebar-accent text-sidebar-foreground" }}
            >
              <n.icon className="size-4" />
              <span className="flex-1">{n.label}</span>
              {n.to === "/requests" && pending > 0 && (
                <span className="rounded-full bg-primary px-1.5 text-xs font-semibold text-primary-foreground">
                  {pending}
                </span>
              )}
            </Link>
          ))}
        </nav>
        <div className="border-t border-sidebar-border pt-4">
          <p className="truncate text-xs text-muted-foreground">{user.email}</p>
          <button
            onClick={() => supabase.auth.signOut()}
            className="mt-2 flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
          >
            <LogOut className="size-4" /> Sair
          </button>
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        {activeCount > 0 && (
          <div className="flex items-center justify-center gap-2 bg-success/15 px-4 py-1.5 text-xs font-medium text-success">
            <Radio className="size-3.5 pulse-dot rounded-full" /> {activeCount} sessão(ões)
            remota(s) ativa(s) envolvendo sua conta
          </div>
        )}
        <nav className="flex gap-1 overflow-x-auto border-b px-3 py-2 md:hidden">
          {NAV.map((n) => (
            <Link
              key={n.to}
              to={n.to}
              className="flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs text-muted-foreground"
              activeProps={{ className: "bg-accent text-foreground" }}
            >
              <n.icon className="size-3.5" />
              {n.label}
            </Link>
          ))}
        </nav>
        <main className="mx-auto w-full max-w-6xl flex-1 p-4 md:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
