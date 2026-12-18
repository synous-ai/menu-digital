import { NextResponse } from "next/server";
import { clientAddress } from "@/lib/auth";
import { isLimited, recordAttempt } from "@/lib/rate-limit";
import { buildInquiryMessage, cleanNote, whatsappTarget } from "@/eleva/domain/inquiry";
import { checkPickup, localNow } from "@/eleva/domain/pickup";
import { computeQuote, MAX_LINES, type CartLineInput } from "@/eleva/domain/quote";
import { countInquiry } from "@/eleva/db/catalog-repo";
import { appDb } from "@/eleva/server/context";
import { resolveMenu } from "@/eleva/server/menu";

/**
 * Builds the WhatsApp inquiry on the server from the current catalog. Prices,
 * totals and ids sent by the browser are only selections: everything is
 * recomputed here. Nothing is stored about the buyer and no sale is recorded.
 */
/** Host of an Origin header; "null" (sandboxed frames) or garbage never matches. */
function originHost(origin: string): string | null {
  try {
    return new URL(origin).host;
  } catch {
    return null;
  }
}

export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const origin = request.headers.get("origin");
  if (origin && originHost(origin) !== request.headers.get("host")) {
    return NextResponse.json({ error: "Origen no permitido." }, { status: 403 });
  }
  const key = `consulta:${slug}:${await clientAddress()}`;
  if (isLimited(key, 60)) return NextResponse.json({ error: "Demasiadas consultas seguidas. Probá en unos minutos." }, { status: 429 });
  recordAttempt(key);

  let body: { lines?: unknown; date?: unknown; time?: unknown; payment?: unknown; note?: unknown; draft?: unknown };
  try {
    const text = await request.text();
    if (text.length > 20_000) throw new Error("too large");
    body = JSON.parse(text);
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("not an object");
  } catch {
    return NextResponse.json({ error: "No pudimos leer la consulta." }, { status: 400 });
  }
  const menu = await resolveMenu(slug, body.draft === true);
  if (!menu) return NextResponse.json({ error: "Carta no encontrada." }, { status: 404 });

  const lines: CartLineInput[] = (Array.isArray(body.lines) ? body.lines.slice(0, MAX_LINES + 1) : []).map((line: any) => ({
    productId: String(line?.productId ?? ""),
    quantity: Number(line?.quantity),
    choiceIds: Array.isArray(line?.choiceIds) ? line.choiceIds.slice(0, 40).map(String) : [],
  }));
  const payment = body.payment === "cash" ? "cash" : "coordinate";
  const quote = computeQuote(menu.snapshot, lines, payment);
  if (quote.issues.length || quote.lines.length === 0) {
    return NextResponse.json({ error: "Revisá tu pedido.", issues: quote.issues }, { status: 409 });
  }
  const pickup = checkPickup(
    { date: String(body.date ?? ""), time: String(body.time ?? "") },
    menu.snapshot.pickup,
    menu.snapshot.timezone,
    new Date(),
    quote.lines.map((line) => line.product),
  );
  if (!pickup.ok) return NextResponse.json({ error: pickup.message, field: pickup.field }, { status: 422 });

  const message = buildInquiryMessage(menu.snapshot, quote, {
    date: String(body.date),
    time: String(body.time),
    payment,
    note: cleanNote(String(body.note ?? "")),
  });
  // Demo and preview menus never get a destination, whatever the request says.
  const target = menu.mode === "live" && menu.whatsapp ? whatsappTarget(menu.whatsapp, message) : null;
  // Only real public traffic is counted: samples and previews seen by the team are not inquiries.
  if (menu.isPublic && menu.mode !== "preview") {
    await countInquiry(appDb.query, menu.snapshot.businessId, "inquiry_prepared", localNow(new Date(), menu.snapshot.timezone)[0]);
  }
  return NextResponse.json(
    {
      message,
      mode: menu.mode,
      whatsapp: target,
      totals: { knownSubtotalCents: quote.knownSubtotalCents, discountCents: quote.discountCents, totalCents: quote.totalCents, pendingUnits: quote.pendingUnits, amountKind: quote.amountKind },
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
