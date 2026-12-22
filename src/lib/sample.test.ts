import { describe, expect, it } from "vitest";
import { parseItemLine, parseMenu, sampleMessage } from "./sample";

describe("parseItemLine", () => {
  it("lê nome, descrição e preço com R$", () => {
    expect(parseItemLine("X-Burger - pão, carne 150g e queijo - R$ 25,90")).toEqual({
      name: "X-Burger", description: "pão, carne 150g e queijo", priceCents: 2590,
    });
  });
  it("aceita pontinhos, barra, tab e centavos sem R$", () => {
    expect(parseItemLine("X-Bacon ........ 29,90")).toMatchObject({ name: "X-Bacon", priceCents: 2990 });
    expect(parseItemLine("Coca lata | 6,00")).toMatchObject({ name: "Coca lata", priceCents: 600 });
    expect(parseItemLine("Suco\t8")).toMatchObject({ name: "Suco", priceCents: 800 });
    expect(parseItemLine("Açaí 500ml 22,00")).toMatchObject({ name: "Açaí 500ml", priceCents: 2200 });
    expect(parseItemLine("Pizza grande R$45")).toMatchObject({ name: "Pizza grande", priceCents: 4500 });
    expect(parseItemLine("Bolo de festa (kg) - R$ 1.200,00")).toMatchObject({ name: "Bolo de festa (kg)", priceCents: 120000 });
  });
  it("não confunde número do nome com preço", () => {
    expect(parseItemLine("Combo 2")).toBeNull();
    expect(parseItemLine("Pizzas 8 fatias")).toBeNull();
    expect(parseItemLine("Lanches")).toBeNull();
  });
});

describe("parseMenu", () => {
  it("monta categorias e junta descrição da linha de baixo", () => {
    const menu = parseMenu(`
      X-Salada - 20,00
      Lanches artesanais:
      X-Burger - R$ 25,90
      pão brioche, carne 150g e cheddar
      X-Bacon ..... 29,90

      Bebidas
      Coca lata | 6,00
      Categoria vazia
    `);
    expect(menu.map((c) => c.name)).toEqual(["Cardápio", "Lanches artesanais", "Bebidas"]);
    expect(menu[1].items[0]).toEqual({ name: "X-Burger", description: "pão brioche, carne 150g e cheddar", priceCents: 2590 });
    expect(menu[2].items).toHaveLength(1);
  });
});

describe("sampleMessage", () => {
  it("leva os dois links", () => {
    const text = sampleMessage({ storeName: "Brasa", storeLink: "https://a/loja/brasa", claimLink: "https://a/ativar/x", sender: "o João" });
    expect(text).toContain("Aqui é o João, da WebTenda.");
    expect(text).toContain("https://a/loja/brasa");
    expect(text).toContain("https://a/ativar/x");
  });
});
