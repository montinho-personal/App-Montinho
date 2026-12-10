import { describe, expect, it } from "vitest";
import { wodLivreSchema } from "@/lib/validacao/schemas";

describe("WOD com “+ Movimento” deixado vazio", () => {
  it("ignora o movimento sem nome e deixa começar", () => {
    const r = wodLivreSchema.safeParse({
      client_key: "chave-123456",
      blocos: [
        { id: "b1", tipo: "metcon", formato: "for_time", time_cap_seg: 900, esquema: "120/30/6; 10", movimentos: [{ nome: "" }, { nome: "   " }, { nome: "Thruster", reps: "10" }] },
        { id: "b2", tipo: "volta_calma", movimentos: [{ nome: "" }] },
      ],
    });
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.blocos[0].movimentos.map((m) => m.nome)).toEqual(["Thruster"]);
      expect(r.data.blocos[1].movimentos).toEqual([]);
    }
  });
});
