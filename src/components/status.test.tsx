import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { StatusDot, StatusPill } from "@/components/status";

describe("StatusPill", () => {
  it("translates known statuses", () => {
    render(<StatusPill status="pending" />);
    expect(screen.getByText("Aguardando")).toBeInTheDocument();
  });

  it("falls back to the raw status", () => {
    render(<StatusPill status="desconhecido" />);
    expect(screen.getByText("desconhecido")).toBeInTheDocument();
  });
});

describe("StatusDot", () => {
  it("shows online/offline labels", () => {
    const { rerender } = render(<StatusDot online />);
    expect(screen.getByText("Online")).toBeInTheDocument();
    rerender(<StatusDot online={false} />);
    expect(screen.getByText("Offline")).toBeInTheDocument();
  });
});
