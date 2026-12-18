/**
 * Phase 1 acceptance cases that need no browser: prices, quote, pickup,
 * inquiry text and the kit's import numbers.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { buildCards, cardMatches, cardPrice, type CatalogSnapshot } from "../src/eleva/domain/catalog";
import { buildInquiryMessage, whatsappTarget } from "../src/eleva/domain/inquiry";
import { discountCents, formatCents, parsePesosToCents } from "../src/eleva/domain/money";
import { checkPickup } from "../src/eleva/domain/pickup";
import { computeQuote, lineKey } from "../src/eleva/domain/quote";
import { parseTheme } from "../src/eleva/domain/theme";
import { describeImport, parseImportDocument, safeRelativePath } from "../src/eleva/import/contract";
import { snapshotFromImport } from "../src/eleva/import/fixture-adapter";
import { loadKit } from "./eleva-kit";

const kit = loadKit();
const etiopia: CatalogSnapshot = snapshotFromImport(kit.etiopia.doc, kit.etiopia.profile, { businessId: "biz-etiopia" });
const product = (id: string) => etiopia.products.find((item) => item.id === id)!;
const pavlova = product("pavlova");
const filling = (index: number) => `${pavlova.options[0].id}.${pavlova.options[0].choices[index].id}`;

test("money: centavos enteros, formato es-AR y descuento redondeado una vez", () => {
  assert.equal(formatCents(5_700_000), "$57.000");
  assert.equal(formatCents(570_050), "$5.700,50");
  assert.equal(parsePesosToCents("57.000"), 5_700_000);
  assert.equal(parsePesosToCents("57000"), 5_700_000);
  assert.equal(parsePesosToCents("0"), null);
  assert.equal(parsePesosToCents("57.000,5"), 5_700_050);
  assert.equal(parsePesosToCents("abc"), null);
  assert.equal(discountCents(5_700_000, 1000), 570_000);
  assert.equal(discountCents(333, 1000), 33);
});

test("fase 1 · Pavlova de $57.000 sin relleno no permite avanzar", () => {
  assert.equal(pavlova.priceCents, 5_700_000);
  const quote = computeQuote(etiopia, [{ productId: "pavlova", quantity: 1, choiceIds: [] }], "coordinate");
  assert.equal(quote.lines.length, 0);
  assert.match(quote.issues[0].message, /Elegí una opción de «Relleno»/);
});

test("fase 1 · Pavlova con relleno y efectivo: $57.000, descuento $5.700, estimación $51.300", () => {
  const quote = computeQuote(etiopia, [{ productId: "pavlova", quantity: 1, choiceIds: [filling(0)] }], "cash");
  assert.deepEqual(quote.issues, []);
  assert.equal(formatCents(quote.knownSubtotalCents), "$57.000");
  assert.equal(formatCents(quote.discountCents), "$5.700");
  assert.equal(formatCents(quote.totalCents), "$51.300");
  assert.equal(quote.amountKind, "total");
  const coordinate = computeQuote(etiopia, [{ productId: "pavlova", quantity: 1, choiceIds: [filling(0)] }], "coordinate");
  assert.equal(coordinate.discountCents, 0);
  // A sample discount (mode demo) never applies once the menu is live.
  const live = computeQuote({ ...etiopia, status: "live" }, [{ productId: "pavlova", quantity: 1, choiceIds: [filling(0)] }], "cash");
  assert.equal(etiopia.discount?.mode, "demo");
  assert.equal(live.discountCents, 0);
});

test("fase 1 · dos rellenos distintos y un tercero repetido generan dos líneas", () => {
  const quote = computeQuote(
    etiopia,
    [
      { productId: "pavlova", quantity: 1, choiceIds: [filling(0)] },
      { productId: "pavlova", quantity: 1, choiceIds: [filling(1)] },
      { productId: "pavlova", quantity: 1, choiceIds: [filling(1)] },
    ],
    "coordinate",
  );
  assert.equal(quote.lines.length, 2);
  assert.deepEqual(quote.lines.map((line) => line.quantity), [1, 2]);
  assert.equal(quote.units, 3);
  assert.notEqual(lineKey("biz-etiopia", pavlova, [filling(0)]), lineKey("biz-etiopia", pavlova, [filling(1)]));
  assert.ok(lineKey("biz-etiopia", pavlova, [filling(0)]).startsWith("biz-etiopia|pavlova|"));
});

test("fase 1 · Pavlova + Chajá en efectivo: parcial $51.300 y una unidad por cotizar; Chajá sola sin total", () => {
  const mixed = computeQuote(
    etiopia,
    [
      { productId: "pavlova", quantity: 1, choiceIds: [filling(1)] },
      { productId: "torta-chaja", quantity: 1, choiceIds: [] },
    ],
    "cash",
  );
  assert.equal(mixed.amountKind, "partial");
  assert.equal(formatCents(mixed.totalCents), "$51.300");
  assert.equal(mixed.pendingUnits, 1);
  const text = buildInquiryMessage(etiopia, mixed, { date: "2030-01-10", time: "10:00", payment: "cash", note: "" });
  assert.match(text, /Parcial estimado \$51\.300/);
  assert.match(text, /Falta confirmar el importe de 1 unidad\./);

  const alone = computeQuote(etiopia, [{ productId: "torta-chaja", quantity: 1, choiceIds: [] }], "cash");
  assert.equal(alone.amountKind, "none");
  const aloneText = buildInquiryMessage(etiopia, alone, { date: "2030-01-10", time: "10:00", payment: "cash", note: "" });
  assert.doesNotMatch(aloneText, /\$\d/);
  assert.doesNotMatch(aloneText, /estimado/);
});

test("fase 1 · Carrot Cake sin precio o presentación mixta nunca muestra «Desde $0»", () => {
  const cards = buildCards(etiopia.products);
  assert.equal(cards.length, 48);
  const carrot = cards.find((card) => card.members.some((member) => member.id === "carrot-cake"))!;
  assert.equal(carrot.members.length, 2);
  assert.deepEqual(cardPrice(carrot), { kind: "quote" });

  const chocotorta = cards.find((card) => card.members.some((member) => member.id === "chocotorta"))!;
  const mixed = { ...chocotorta, members: chocotorta.members.map((member, index) => (index === 1 ? { ...member, priceMode: "quote" as const, priceCents: null } : member)) };
  const label = cardPrice(mixed);
  assert.equal(label.kind, "price");
  assert.ok(label.kind === "price" && label.cents > 0);
  const paused = { ...chocotorta, members: chocotorta.members.map((member) => ({ ...member, paused: member.id === "chocotorta" })) };
  const pausedLabel = cardPrice(paused);
  assert.ok(pausedLabel.kind === "price" && pausedLabel.cents === chocotorta.members.find((m) => m.id !== "chocotorta")!.priceCents);
  const allPaused = { ...chocotorta, members: chocotorta.members.map((member) => ({ ...member, paused: true })) };
  assert.deepEqual(cardPrice(allPaused), { kind: "paused" });
  const quote = computeQuote({ ...etiopia, products: etiopia.products.map((p) => (p.id === "chocotorta" ? { ...p, paused: true } : p)) }, [{ productId: "chocotorta", quantity: 1, choiceIds: [] }], "cash");
  assert.equal(quote.lines.length, 0);
  assert.match(quote.issues[0].message, /pausado/);
});

test("fase 1 · retiro: fecha pasada, horario inválido, plazo insuficiente y medianoche de Buenos Aires", () => {
  const rules = etiopia.pickup;
  const tz = etiopia.timezone;
  // 18/12 02:30 UTC = 17/12 23:30 en Buenos Aires. Un dispositivo en UTC ya cree que es 18/12.
  const lateNight = new Date("2026-12-18T02:30:00Z");
  const past = checkPickup({ date: "2026-12-17", time: "20:00" }, rules, tz, lateNight);
  assert.equal(past.ok, false);
  assert.ok(!past.ok && /futuras/.test(past.message));
  assert.ok(checkPickup({ date: "2026-12-18", time: "09:00" }, rules, tz, lateNight).ok);
  // 18/12 03:30 UTC = 00:30 del 18/12 en Buenos Aires: el 17 ya pasó aunque en Tokio sea mediodía.
  const afterMidnight = new Date("2026-12-18T03:30:00Z");
  assert.equal(checkPickup({ date: "2026-12-17", time: "19:00" }, rules, tz, afterMidnight).ok, false);
  const hours = checkPickup({ date: "2026-12-19", time: "21:30" }, rules, tz, lateNight);
  assert.ok(!hours.ok && /entre las 09:00 y las 20:00/.test(hours.message));
  assert.equal(checkPickup({ date: "2026-02-30", time: "10:00" }, rules, tz, lateNight).ok, false);
  assert.equal(checkPickup({ date: "2026-12-19", time: "25:00" }, rules, tz, lateNight).ok, false);
  const slow = { ...pavlova, leadTimeHours: 48 };
  const short = checkPickup({ date: "2026-12-18", time: "10:00" }, rules, tz, lateNight, [slow]);
  assert.ok(!short.ok && /48 h/.test(short.message));
  assert.ok(checkPickup({ date: "2026-12-20", time: "10:00" }, rules, tz, lateNight, [slow]).ok);
});

test("fase 1 · mensaje con tildes, emojis, saltos y ampersand: el texto decodificado coincide", () => {
  const quote = computeQuote(etiopia, [{ productId: "pavlova", quantity: 2, choiceIds: [filling(1)] }], "cash");
  const note = "Sin nueces 🥜 & con vela\nfeliz cumple, Ñandú";
  const text = buildInquiryMessage(etiopia, quote, { date: "2030-01-10", time: "16:30", payment: "cash", note });
  assert.match(text, /Nota · Sin nueces 🥜 & con vela feliz cumple, Ñandú/);
  assert.match(text, /^¡Hola, Etiopía! Quisiera consultar por este pedido para retirar en Argos 1780\./);
  assert.match(text, /2 × Pavlova · 20 cm — \$114\.000\n {3}Relleno · Dulce de leche, chantilly y frutos rojos/);
  assert.match(text, /Retiro solicitado el 10\/01\/2030 a las 16:30 h\./);
  assert.match(text, /Descuento \(10% en efectivo\) −\$11\.400/);
  assert.match(text, /Total estimado \$102\.600/);
  assert.ok(text.endsWith("¿Me confirman disponibilidad y total?"));
  const target = whatsappTarget("5491100000000", text)!;
  assert.equal(target.withText, true);
  assert.equal(decodeURIComponent(target.url.split("?text=")[1]), text);
  assert.equal(new URL(target.url).searchParams.get("text"), text);
  assert.equal(whatsappTarget("abc", text), null);
  assert.equal(whatsappTarget("5491100000000", "x".repeat(3000))?.withText, false);
});

test("búsqueda tolera mayúsculas y tildes", () => {
  const cards = buildCards(etiopia.products);
  assert.ok(cards.some((card) => cardMatches(card, "TIRAMISU")));
  assert.ok(cards.some((card) => cardMatches(card, "budín")));
  assert.ok(cards.some((card) => cardMatches(card, "dulce de leche")));
  assert.equal(cards.filter((card) => cardMatches(card, "zzzz")).length, 0);
});

test("fase 2 · números del kit de Etiopía y del negocio de prueba", () => {
  assert.deepEqual(describeImport(kit.etiopia.doc), {
    rows: 53, fixed: 48, quote: 5, byRequest: 9, withPhoto: 53, categories: 9, groups: 5, configurable: 4, cards: 48,
  });
  assert.equal(kit.obrador.doc.items.length, 5);
  assert.equal(kit.obrador.doc.items.filter((item) => item.imagePath).length, 0);
  assert.equal(kit.etiopia.doc.whatsappCandidate, "5492254551534");
  const ids = kit.etiopia.doc.items.flatMap((item) => item.options.flatMap((group) => [group.id, ...group.choices.map((choice) => choice.id)]));
  assert.ok(ids.every((id) => /^[a-z0-9]{4,16}$/.test(id)));
  const again = parseImportDocument(kit.etiopia.raw);
  assert.ok(again.ok);
  assert.deepEqual(again.ok && again.doc.items.find((item) => item.externalId === "box-desayuno")!.options, kit.etiopia.doc.items.find((item) => item.externalId === "box-desayuno")!.options);
});

test("importación: rutas inseguras, precios dudosos y temas con CSS se rechazan", () => {
  for (const bad of ["../x.webp", "/etc/passwd", "C:/x.webp", "img\\x.webp", "https://x.test/a.webp", "img//a.webp", "img/./a.webp", ""]) {
    assert.equal(safeRelativePath(bad), null, bad);
  }
  assert.equal(safeRelativePath("img/pavlova.webp"), "img/pavlova.webp");
  const base = structuredClone(kit.etiopia.raw) as any;
  base.items[0].price_cents = 0;
  assert.equal(parseImportDocument(base).ok, false);
  const quoteWithAmount = structuredClone(kit.etiopia.raw) as any;
  quoteWithAmount.items.find((item: any) => item.price_mode === "quote").price_cents = 100;
  assert.equal(parseImportDocument(quoteWithAmount).ok, false);
  const traversal = structuredClone(kit.etiopia.raw) as any;
  traversal.items[0].image = "../../secret.webp";
  assert.equal(parseImportDocument(traversal).ok, false);
  assert.equal(parseTheme({ tokens: { ...kit.etiopia.doc.theme!.tokens, ink: "red;}body{x" } }).ok, false);
  assert.equal(parseTheme({ tokens: { ...kit.etiopia.doc.theme!.tokens, ink: "#eeeeee" } }).ok, false);
  assert.ok(kit.obrador.doc.theme && kit.obrador.doc.theme.tokens.ink === "#3a1c26");
});
