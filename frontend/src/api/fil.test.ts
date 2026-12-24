import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { chaines } from "../essais/fabrique";
import { suivre } from "./fil";

class FausseSource extends EventTarget {
  static toutes: FausseSource[] = [];
  onerror: () => void = () => undefined;
  fermee = false;
  constructor() {
    super();
    FausseSource.toutes.push(this);
  }
  close() {
    this.fermee = true;
  }
  dire(type: string, donnees: unknown) {
    this.dispatchEvent(new MessageEvent(type, { data: JSON.stringify(donnees) }));
  }
}
const derniere = () => FausseSource.toutes.at(-1)!;

const ecoute = () => ({
  antenne: vi.fn(),
  chaine: vi.fn(),
  fixe: vi.fn(),
  spectateurs: vi.fn(),
  connexion: vi.fn(),
});
let fil: ReturnType<typeof suivre> | undefined;

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("EventSource", FausseSource);
  FausseSource.toutes = [];
});
afterEach(() => {
  fil?.arreter();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("le fil d'événements", () => {
  it("distribue ce qu'il reçoit", () => {
    const e = ecoute();
    fil = suivre(e);
    derniere().dire("antenne", {
      maintenant_ms: 5,
      version: 1,
      chaines: Object.values(chaines()),
    });
    derniere().dire("spectateurs", { chaine: "films", spectateurs: 3 });
    expect(e.antenne).toHaveBeenCalledOnce();
    expect(e.spectateurs).toHaveBeenCalledWith("films", 3);
    expect(e.connexion).toHaveBeenLastCalledWith(true);
  });

  it("revient tout seul, de plus en plus lentement, et ne se plaint qu'après trois secondes", () => {
    const e = ecoute();
    fil = suivre(e);
    derniere().onerror();
    vi.advanceTimersByTime(600);
    expect(FausseSource.toutes).toHaveLength(2);
    derniere().onerror();
    vi.advanceTimersByTime(600);
    expect(FausseSource.toutes).toHaveLength(2);
    vi.advanceTimersByTime(600);
    expect(FausseSource.toutes).toHaveLength(3);
    expect(e.connexion).not.toHaveBeenCalled();
    derniere().onerror();
    vi.advanceTimersByTime(3000);
    expect(e.connexion).toHaveBeenLastCalledWith(false);
    derniere().dire("spectateurs", { chaine: "films", spectateurs: 0 });
    expect(e.connexion).toHaveBeenLastCalledWith(true);
  });

  it("rouvre un fil muet : la machine a dormi, ou un relais a tout gardé", () => {
    fil = suivre(ecoute());
    vi.advanceTimersByTime(51_000);
    expect(FausseSource.toutes.length).toBeGreaterThan(1);
    expect(FausseSource.toutes[0]?.fermee).toBe(true);
  });
});
