import { afterEach, describe, expect, it, vi } from "vitest";
import { type Api, ErreurApi } from "../api/client";
import { type Seance } from "../api/types";
import { grille, seance } from "../essais/fabrique";
import { ErreurFlux, Ouverture } from "./ouverture";

vi.mock("./codecs", () => ({ codecsEnPlus: () => Promise.resolve([]) }));
vi.mock("./hls", () => {
  class Hls {
    static Events = { ERROR: "erreur" };
    static ErrorTypes = {};
    on = () => undefined;
    loadSource = () => undefined;
    attachMedia = (v: HTMLVideoElement) => {
      setTimeout(() => v.dispatchEvent(new Event("canplay")), 5);
    };
    destroy = () => undefined;
  }
  return { Hls, saitLire: () => true, creerHls: () => new Hls() };
});

const demande = {
  chaine: "films",
  seq: 101,
  position_ms: 0,
  qualite: "auto",
  audio: null,
  incruste: null,
} as const;
const OPTIONS = { delai_ms: 0, prudent: false, lancer: false };

function monter(options = OPTIONS) {
  let repondre: (s: Seance) => void = () => undefined;
  let refuser: (e: Error) => void = () => undefined;
  const api = {
    ouvrir: vi.fn(
      () =>
        new Promise<Seance>((ok, ko) => {
          repondre = ok;
          refuser = ko;
        }),
    ),
    fin: vi.fn(),
    vie: vi.fn(() => Promise.resolve()),
  };
  const video = document.createElement("video");
  video.pause = vi.fn();
  const o = new Ouverture(video, demande, api as unknown as Api, options, vi.fn());
  return {
    o,
    api,
    repondre: (s: Seance) => {
      repondre(s);
    },
    refuser: (e: Error) => {
      refuser(e);
    },
  };
}

describe("une ouverture", () => {
  it("rend la séance d'une demande abandonnée entre-temps", async () => {
    const { o, api, repondre } = monter();
    await vi.waitFor(() => {
      expect(api.ouvrir).toHaveBeenCalledOnce();
    });
    o.abandonner();
    expect(api.fin).not.toHaveBeenCalled();
    repondre(seance(grille([60, 30])[1]!, 0));
    await o.prete;
    expect(api.fin).toHaveBeenCalledWith("jeton-101");
  });

  it("ne demande rien si on l'abandonne pendant son attente", async () => {
    const { o, api } = monter();
    o.abandonner();
    await o.prete;
    expect(api.ouvrir).not.toHaveBeenCalled();
    expect(api.fin).not.toHaveBeenCalled();
  });

  it("après un échec de décodage, demande une conversion, pas le même fichier", async () => {
    const { api } = monter({ ...OPTIONS, prudent: true });
    await vi.waitFor(() => {
      expect(api.ouvrir).toHaveBeenCalledWith({ ...demande, codecs: [], qualite: "1080" });
    });
  });

  describe("devant un flux que le navigateur ne décode pas, sans le dire", () => {
    const attendre_s = (s: number) => vi.advanceTimersByTimeAsync(s * 1000);
    async function ouvrir(etat: { readyState: number; fin: number }) {
      vi.useFakeTimers();
      const { o, repondre } = monter();
      let issue = "attend";
      o.prete.then(
        () => (issue = "vue"),
        (e: unknown) => (issue = e instanceof ErreurFlux ? e.perte : "autre"),
      );
      Object.defineProperties(o.video, {
        readyState: { get: () => etat.readyState },
        currentTime: { get: () => 10, set: () => undefined },
        buffered: { value: { length: 1, start: () => 9, end: () => etat.fin } },
      });
      await attendre_s(0);
      repondre(seance(grille([60, 30])[1]!, 0));
      return { o, dit: () => issue };
    }
    afterEach(() => {
      vi.useRealTimers();
    });

    it("renonce au bout de cinq secondes", async () => {
      const { dit } = await ouvrir({ readyState: 1, fin: 40 });
      await attendre_s(4);
      expect(dit()).toBe("attend");
      await attendre_s(3);
      expect(dit()).toBe("muet");
    });

    it("attend tant que c'est le réseau qui manque", async () => {
      const { o, dit } = await ouvrir({ readyState: 1, fin: 11 });
      await attendre_s(60);
      expect(dit()).toBe("attend");
      o.abandonner();
    });

    it("se tait quand l'image arrive", async () => {
      const etat = { readyState: 1, fin: 40 };
      const { o, dit } = await ouvrir(etat);
      await attendre_s(3);
      etat.readyState = 4;
      await attendre_s(60);
      expect(dit()).not.toBe("muet");
      expect(o.morte).toBe(false);
      o.abandonner();
    });
  });

  it("ne resservira pas une fois refusée", async () => {
    const { o, api, refuser } = monter();
    await vi.waitFor(() => {
      expect(api.ouvrir).toHaveBeenCalledOnce();
    });
    refuser(new ErreurApi("pas_encore", 409));
    await expect(o.prete).rejects.toThrow();
    expect(o.morte).toBe(true);
  });

  it("en réserve, se pose au début du tampon : partir de zéro buterait sur un trou", async () => {
    const { o, api, repondre } = monter();
    await vi.waitFor(() => {
      expect(api.ouvrir).toHaveBeenCalledOnce();
    });
    let ici = 0;
    Object.defineProperties(o.video, {
      readyState: { value: 4 },
      buffered: { value: { length: 1, start: () => 0.1, end: () => 52 } },
      currentTime: {
        get: () => ici,
        set: (s: number) => {
          ici = s;
          setTimeout(() => o.video.dispatchEvent(new Event("seeked")), 5);
        },
      },
    });
    repondre(seance(grille([60, 30])[1]!, 0));
    await o.prete;
    expect(ici).toBeCloseTo(0.11);
    expect(o.vue).toBe(true);
  });
});
