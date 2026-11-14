import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export function AddDeviceDialog({ variant = "outline" }: { variant?: "outline" | "glow" }) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [os, setOs] = useState("android");
  const [model, setModel] = useState("");
  const [busy, setBusy] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    setBusy(true);

    // `device_code` is generated with random() + UNIQUE, so a collision (23505)
    // is possible. Retry a few times before surfacing the error.
    let message = "Não foi possível cadastrar o dispositivo.";
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const { data, error } = await supabase
        .from("devices")
        .insert({ owner_id: user.id, name: name.trim(), os, model: model.trim() || null })
        .select()
        .single();

      if (!error) {
        setBusy(false);
        toast.success(`Dispositivo cadastrado. ID: ${data.device_code}`);
        qc.invalidateQueries({ queryKey: ["devices"] });
        setOpen(false);
        setName("");
        setModel("");
        return;
      }

      message = error.message;
      if (error.code !== "23505") break;
    }

    setBusy(false);
    toast.error(message);
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant={variant}>
          <Plus /> Adicionar dispositivo
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Novo dispositivo</DialogTitle>
          <DialogDescription>
            Um ID exclusivo de 9 dígitos será gerado. O app nativo usará esse registro.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={save} className="space-y-4">
          <div className="space-y-1.5">
            <Label>Nome personalizado</Label>
            <Input
              required
              maxLength={60}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Notebook do escritório"
            />
          </div>
          <div className="space-y-1.5">
            <Label>Sistema operacional</Label>
            <Select value={os} onValueChange={setOs}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="android">Android</SelectItem>
                <SelectItem value="windows">Windows</SelectItem>
                <SelectItem value="web">Web</SelectItem>
                <SelectItem value="other">Outro</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Modelo</Label>
            <Input
              maxLength={80}
              value={model}
              onChange={(e) => setModel(e.target.value)}
              placeholder="Galaxy S24 / Dell XPS 13"
            />
          </div>
          <Button type="submit" variant="glow" className="w-full" disabled={busy}>
            Cadastrar
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
