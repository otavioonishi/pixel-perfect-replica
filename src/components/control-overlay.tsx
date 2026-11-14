import { useCallback, useEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import {
  ChevronLeft,
  Circle,
  Home,
  Keyboard,
  LayoutGrid,
  Loader2,
  MousePointerClick,
} from "lucide-react";
import { normalizePoint, type ControlCommand } from "@/lib/input-protocol";

type Props = {
  videoRef: RefObject<HTMLVideoElement | null>;
  ready: boolean;
  onSend: (command: ControlCommand) => boolean;
};

type Gesture = {
  startX: number;
  startY: number;
  x: number;
  y: number;
  startedAt: number;
  moved: boolean;
  consumed: boolean;
  timer: number | undefined;
};

const LONG_PRESS_MS = 550;
const MOVE_THRESHOLD = 10;

export function ControlOverlay({ videoRef, ready, onSend }: Props) {
  const surfaceRef = useRef<HTMLDivElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const [typing, setTyping] = useState(false);
  const [draft, setDraft] = useState("");

  const pointFor = useCallback(
    (clientX: number, clientY: number) => {
      const video = videoRef.current;
      if (!video) return null;
      const rect = video.getBoundingClientRect();
      return normalizePoint(
        clientX,
        clientY,
        { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
        video.videoWidth,
        video.videoHeight,
      );
    },
    [videoRef],
  );

  useEffect(() => {
    const element = surfaceRef.current;
    if (!element) return;
    const onWheel = (event: WheelEvent) => {
      const point = pointFor(event.clientX, event.clientY);
      if (!point) return;
      event.preventDefault();
      const dy = Math.max(-1, Math.min(1, event.deltaY / 300));
      if (dy !== 0) onSend({ t: "scroll", x: point.x, y: point.y, dy });
    };
    element.addEventListener("wheel", onWheel, { passive: false });
    return () => element.removeEventListener("wheel", onWheel);
  }, [onSend, pointFor]);

  function clearTimer(current: Gesture | null) {
    if (current?.timer) {
      window.clearTimeout(current.timer);
      current.timer = undefined;
    }
  }

  function onPointerDown(event: React.PointerEvent<HTMLDivElement>) {
    if (!ready) return;
    const point = pointFor(event.clientX, event.clientY);
    if (!point) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    const current: Gesture = {
      startX: event.clientX,
      startY: event.clientY,
      x: point.x,
      y: point.y,
      startedAt: Date.now(),
      moved: false,
      consumed: false,
      timer: undefined,
    };
    current.timer = window.setTimeout(() => {
      if (current.consumed) return;
      current.consumed = true;
      onSend({ t: "long", x: point.x, y: point.y });
    }, LONG_PRESS_MS);
    gesture.current = current;
  }

  function onPointerMove(event: React.PointerEvent<HTMLDivElement>) {
    const current = gesture.current;
    if (!current) return;
    if (
      Math.hypot(event.clientX - current.startX, event.clientY - current.startY) > MOVE_THRESHOLD
    ) {
      current.moved = true;
      clearTimer(current);
    }
  }

  function onPointerUp(event: React.PointerEvent<HTMLDivElement>) {
    const current = gesture.current;
    gesture.current = null;
    if (!current) return;
    clearTimer(current);
    if (current.consumed) return;
    const point = pointFor(event.clientX, event.clientY);
    if (!point) return;
    if (current.moved) {
      onSend({
        t: "swipe",
        x1: current.x,
        y1: current.y,
        x2: point.x,
        y2: point.y,
        ms: Math.min(700, Math.max(120, Date.now() - current.startedAt)),
      });
      return;
    }
    onSend({ t: "tap", x: current.x, y: current.y });
  }

  function onPointerCancel() {
    clearTimer(gesture.current);
    gesture.current = null;
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (!ready) return;
    if (event.key === "Escape") {
      event.preventDefault();
      onSend({ t: "key", code: "back" });
      return;
    }
    if (event.key === "Backspace") {
      event.preventDefault();
      onSend({ t: "key", code: "delete" });
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      onSend({ t: "key", code: "enter" });
      return;
    }
    if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault();
      onSend({ t: "text", value: event.key });
    }
  }

  function submitText(event: React.FormEvent) {
    event.preventDefault();
    const value = draft.trim();
    if (!value) return;
    onSend({ t: "text", value });
    setDraft("");
  }

  return (
    <>
      <div
        ref={surfaceRef}
        role="application"
        aria-label="Superfície de controle remoto"
        tabIndex={0}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
        onKeyDown={onKeyDown}
        className="absolute inset-0 cursor-crosshair touch-none outline-none"
      />

      <div
        className="absolute left-1/2 top-3 flex -translate-x-1/2 items-center gap-1 rounded-lg border border-white/15 bg-black/70 p-1 text-xs text-white backdrop-blur"
        onPointerDown={(event) => event.stopPropagation()}
      >
        <button
          type="button"
          className="flex items-center gap-1 rounded px-2 py-1 hover:bg-white/10"
          onClick={() => onSend({ t: "key", code: "back" })}
        >
          <ChevronLeft className="size-3.5" /> Voltar
        </button>
        <button
          type="button"
          className="flex items-center gap-1 rounded px-2 py-1 hover:bg-white/10"
          onClick={() => onSend({ t: "key", code: "home" })}
        >
          <Home className="size-3.5" /> Início
        </button>
        <button
          type="button"
          className="flex items-center gap-1 rounded px-2 py-1 hover:bg-white/10"
          onClick={() => onSend({ t: "key", code: "recents" })}
        >
          <LayoutGrid className="size-3.5" /> Recentes
        </button>
        <button
          type="button"
          className="flex items-center gap-1 rounded px-2 py-1 hover:bg-white/10"
          onClick={() => setTyping((value) => !value)}
        >
          <Keyboard className="size-3.5" /> Digitar
        </button>
      </div>

      {typing && (
        <form
          onSubmit={submitText}
          className="absolute left-1/2 top-14 flex w-[min(90%,26rem)] -translate-x-1/2 gap-2 rounded-lg border border-white/15 bg-black/80 p-2 backdrop-blur"
          onPointerDown={(event) => event.stopPropagation()}
        >
          <input
            autoFocus
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder="Texto para o campo focado no aparelho"
            className="min-w-0 flex-1 rounded bg-white/10 px-2 py-1.5 text-xs text-white outline-none placeholder:text-white/40"
          />
          <button
            type="submit"
            className="rounded bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground"
          >
            Enviar
          </button>
        </form>
      )}

      {!ready && (
        <div className="pointer-events-none absolute inset-x-0 bottom-16 flex justify-center">
          <span className="flex items-center gap-2 rounded-full border border-white/15 bg-black/70 px-3 py-1.5 text-xs text-white backdrop-blur">
            <Loader2 className="size-3.5 animate-spin" /> Conectando o canal de controle…
          </span>
        </div>
      )}

      <div className="pointer-events-none absolute bottom-3 left-3 flex items-center gap-2 text-[11px] text-white/70">
        <MousePointerClick className="size-3.5" /> Toque, arraste, use a roda ou o teclado
        <span className="hidden items-center gap-1 sm:flex">
          <Circle className="size-2 fill-success text-success" /> controle ativo
        </span>
      </div>
    </>
  );
}
