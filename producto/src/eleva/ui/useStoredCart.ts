"use client";

import { useCallback, useEffect, useState } from "react";
import type { CatalogSnapshot } from "../domain/catalog";
import { computeQuote, lineKey, MAX_QUANTITY, type CartLineInput } from "../domain/quote";

/**
 * Cart and favorites kept on the device, keyed by business and environment.
 * Only product ids, quantities, option ids and the unit price last shown are
 * stored: never names, phones, notes, dates or permissions. When the catalog
 * version changed, the stored lines are checked again and the buyer is told
 * only what actually changed.
 */
type Stored = { version: string; lines: CartLineInput[]; seen?: Record<string, number | null> };

const seenPrices = (lines: { key: string; unitCents: number | null }[]) => Object.fromEntries(lines.map((line) => [line.key, line.unitCents]));

const isLine = (value: unknown): value is CartLineInput => {
  const line = value as CartLineInput | null;
  return (
    !!line &&
    typeof line.productId === "string" &&
    Number.isInteger(line.quantity) &&
    Array.isArray(line.choiceIds) &&
    line.choiceIds.every((id) => typeof id === "string")
  );
};

const keyFor = (env: string, businessId: string, what: string) => `eleva:v1:${env}:${businessId}:${what}`;

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage full or blocked: the cart simply lives in memory.
  }
}

export function useStoredCart(snapshot: CatalogSnapshot, env: string) {
  const cartKey = keyFor(env, snapshot.businessId, "cart");
  const favKey = keyFor(env, snapshot.businessId, "fav");
  const [lines, setLines] = useState<CartLineInput[]>([]);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [changes, setChanges] = useState<string[]>([]);

  useEffect(() => {
    const stored = read<Stored | null>(cartKey, null);
    const known = new Set(snapshot.products.map((product) => product.id));
    setFavorites(read<string[]>(favKey, []).filter((id) => typeof id === "string" && known.has(id)));
    if (!stored || !Array.isArray(stored.lines)) return;
    // Storage can be edited or corrupted on the device: keep only well formed lines.
    const valid = stored.lines.filter(isLine).slice(0, 50);
    if (stored.version === snapshot.version && valid.length === stored.lines.length) {
      setLines(valid);
      return;
    }
    const review = computeQuote(snapshot, valid, "coordinate");
    const next = review.lines.map((line) => ({ productId: line.product.id, quantity: line.quantity, choiceIds: line.chosen.map((c) => `${c.groupId}.${c.choiceId}`) }));
    const notes = review.issues.map((issue) => issue.message);
    const seen = stored.seen ?? {};
    for (const line of review.lines) {
      if (line.key in seen && seen[line.key] !== line.unitCents) notes.push(`Cambió el precio de «${line.product.title}».`);
    }
    setLines(next);
    // Save under the new version so the notice is shown once, not on every visit.
    write(cartKey, { version: snapshot.version, lines: next, seen: seenPrices(review.lines) } satisfies Stored);
    setChanges(notes);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cartKey, favKey, snapshot.version]);

  const persist = useCallback(
    (next: CartLineInput[]) => {
      setLines(next);
      write(cartKey, { version: snapshot.version, lines: next, seen: seenPrices(computeQuote(snapshot, next, "coordinate").lines) } satisfies Stored);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [cartKey, snapshot.version],
  );

  const add = useCallback(
    (line: CartLineInput): string | null => {
      const product = snapshot.products.find((item) => item.id === line.productId);
      if (!product) return "Este producto ya no está en la carta.";
      const key = lineKey(snapshot.businessId, product, line.choiceIds);
      const index = lines.findIndex((current) => {
        const other = snapshot.products.find((item) => item.id === current.productId);
        return other && lineKey(snapshot.businessId, other, current.choiceIds) === key;
      });
      if (index < 0) {
        persist([...lines, line]);
        return null;
      }
      const quantity = lines[index].quantity + line.quantity;
      if (quantity > MAX_QUANTITY) return `Máximo ${MAX_QUANTITY} unidades en total.`;
      persist(lines.map((current, i) => (i === index ? { ...current, quantity } : current)));
      return null;
    },
    [lines, persist, snapshot],
  );

  const setQuantity = useCallback(
    (index: number, quantity: number) => persist(lines.map((line, i) => (i === index ? { ...line, quantity: Math.max(1, Math.min(MAX_QUANTITY, quantity)) } : line))),
    [lines, persist],
  );
  const remove = useCallback((index: number) => persist(lines.filter((_, i) => i !== index)), [lines, persist]);

  const toggleFavorite = useCallback(
    (id: string) => {
      const next = favorites.includes(id) ? favorites.filter((item) => item !== id) : [...favorites, id];
      setFavorites(next);
      write(favKey, next);
    },
    [favKey, favorites],
  );

  return { lines, add, setQuantity, remove, favorites, toggleFavorite, changes, dismissChanges: () => setChanges([]) };
}
