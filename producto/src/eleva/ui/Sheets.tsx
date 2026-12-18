"use client";

import { useRef, useState, type FormEvent } from "react";
import type { CatalogCard, CatalogProduct, CatalogSnapshot, MenuMode } from "../domain/catalog";
import { NOTE_MAX, type WhatsappTarget } from "../domain/inquiry";
import { formatCents } from "../domain/money";
import { checkPickup, localNow } from "../domain/pickup";
import { checkChoices, computeQuote, lineKey, MAX_QUANTITY, type CartLineInput, type PaymentChoice, type Quote } from "../domain/quote";
import { Icon } from "./Icon";

export const money = (cents: number | null, locale = "es-AR") => (cents === null ? "Consultar precio" : formatCents(cents, locale));

/* ---------- Pictures ---------- */

export function Picture({ product, thumb, priority }: { product: CatalogProduct; thumb?: boolean; priority?: boolean }) {
  const [broken, setBroken] = useState(false);
  if (!product.image || broken) {
    return (
      <div className="nophoto" role="img" aria-label={`${product.title} · sin foto`}>
        <Icon name="Cake" />
      </div>
    );
  }
  const src = thumb && product.image.src.startsWith("/img/") ? `${product.image.src}?v=t` : product.image.src;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={product.title}
      width={thumb ? 480 : 1200}
      height={thumb ? 480 : 1200}
      loading={priority ? "eager" : "lazy"}
      fetchPriority={priority ? "high" : "auto"}
      decoding="async"
      style={{ objectPosition: `50% ${product.image.focusY}%` }}
      onError={() => setBroken(true)}
    />
  );
}

export function Stepper({ value, onChange, mini, label }: { value: number; onChange: (next: number) => void; mini?: boolean; label: string }) {
  return (
    <div className={`step ${mini ? "mini" : ""}`} role="group" aria-label={`Cantidad de ${label}`}>
      <button type="button" aria-label="Quitar una unidad" disabled={value <= 1} onClick={() => onChange(value - 1)}>
        <Icon name="Minus" />
      </button>
      <b aria-live="polite">{value}</b>
      <button type="button" aria-label="Sumar una unidad" disabled={value >= MAX_QUANTITY} onClick={() => onChange(value + 1)}>
        <Icon name="Plus" />
      </button>
    </div>
  );
}

/* ---------- Product sheet ---------- */

export function ProductSheet({
  card,
  initialId,
  onAdd,
}: {
  card: CatalogCard;
  initialId: string;
  onAdd: (line: CartLineInput, title: string) => string | null;
}) {
  const [selectedId, setSelectedId] = useState(initialId);
  const [picked, setPicked] = useState<Record<string, string[]>>({});
  const [quantity, setQuantity] = useState(1);
  const [error, setError] = useState("");
  const errorRef = useRef<HTMLParagraphElement>(null);
  const product = card.members.find((member) => member.id === selectedId) ?? card.lead;
  const choiceIds = product.options.flatMap((group) => (picked[group.id] ?? []).map((id) => `${group.id}.${id}`));
  const extras = product.options.reduce(
    (sum, group) => sum + group.choices.filter((choice) => (picked[group.id] ?? []).includes(choice.id)).reduce((s, c) => s + c.extraCents, 0),
    0,
  );
  const unit = product.priceCents === null ? null : product.priceCents + extras;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (product.paused) return;
    const check = checkChoices(product, choiceIds);
    if (!check.ok) {
      setError(check.message);
      requestAnimationFrame(() => errorRef.current?.focus());
      return;
    }
    const problem = onAdd({ productId: product.id, quantity, choiceIds }, product.title);
    if (problem) setError(problem);
  };

  return (
    <div className="detail">
      <div className="poster">
        <Picture product={product} />
      </div>
      <form className="details" onSubmit={submit} noValidate>
        <div className="row eyebrow">
          {product.category}
          {product.presentation && card.members.length === 1 ? ` · ${product.presentation}` : ""}
        </div>
        <h2 id="dialog-title">{product.title}</h2>
        <div className="bigprice">{money(unit)}</div>
        {product.byRequest && (
          <span className="tag">
            <Icon name="Clock3" />
            Solo por encargo
          </span>
        )}
        {product.description && <p className="desc">{product.description}</p>}
        {card.members.length > 1 && (
          <label>
            <span className="label">Presentación</span>
            <select
              className="pick"
              value={product.id}
              onChange={(event) => {
                setSelectedId(event.target.value);
                setPicked({});
                setError("");
              }}
            >
              {card.members.map((member) => (
                <option key={member.id} value={member.id}>
                  {[member.presentation ?? "Presentación", member.paused ? "pausado" : money(member.priceCents)].join(" · ")}
                </option>
              ))}
            </select>
          </label>
        )}
        {product.options.map((group) =>
          group.max === 1 ? (
            <label key={group.id}>
              <span className="label">{group.name}</span>
              <select
                className="pick"
                required={group.min > 0}
                value={picked[group.id]?.[0] ?? ""}
                onChange={(event) => {
                  setPicked({ ...picked, [group.id]: event.target.value ? [event.target.value] : [] });
                  setError("");
                }}
              >
                <option value="">Elegí una opción</option>
                {group.choices.map((choice) => (
                  <option key={choice.id} value={choice.id} disabled={!choice.available}>
                    {choice.name}
                    {choice.extraCents ? ` (+${formatCents(choice.extraCents)})` : ""}
                    {choice.available ? "" : " · no disponible"}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <fieldset key={group.id} className="checks">
              <legend className="label">
                {group.name} · hasta {group.max}
              </legend>
              {group.choices.map((choice) => {
                const on = (picked[group.id] ?? []).includes(choice.id);
                return (
                  <label key={choice.id}>
                    <input
                      type="checkbox"
                      checked={on}
                      disabled={!choice.available}
                      onChange={() => {
                        const current = picked[group.id] ?? [];
                        setPicked({ ...picked, [group.id]: on ? current.filter((id) => id !== choice.id) : [...current, choice.id] });
                        setError("");
                      }}
                    />
                    {choice.name}
                  </label>
                );
              })}
            </fieldset>
          ),
        )}
        {product.note && <small>{product.note}</small>}
        {product.paused && <div className="note">Esta presentación está pausada.</div>}
        <p className="fielderror" role="alert" tabIndex={-1} ref={errorRef}>
          {error}
        </p>
        <div className="row">
          <Stepper value={quantity} onChange={setQuantity} label={product.title} />
          <button className="pill buy" type="submit" disabled={product.paused}>
            {product.paused ? "Pausado" : product.priceCents === null ? "Sumar consulta" : "Agregar al pedido"}
          </button>
        </div>
      </form>
    </div>
  );
}

/* ---------- Cart sheet ---------- */

export type PickupState = { date: string; time: string; payment: PaymentChoice; note: string };

export function EstimateSummary({ quote, snapshot }: { quote: Quote; snapshot: CatalogSnapshot }) {
  return (
    <div className="totals" aria-live="polite">
      {quote.knownSubtotalCents > 0 && (
        <>
          <div className="row">
            <span>Subtotal{quote.pendingUnits ? " con precio" : ""}</span>
            <b>{money(quote.knownSubtotalCents)}</b>
          </div>
          {quote.discountCents > 0 && (
            <div className="row saving">
              <span>{snapshot.discount?.label}</span>
              <b>−{money(quote.discountCents)}</b>
            </div>
          )}
          <div className="row total">
            <b>{quote.pendingUnits ? "Parcial estimado" : "Total estimado"}</b>
            <b>{money(quote.totalCents)}</b>
          </div>
        </>
      )}
      {quote.pendingUnits > 0 && (
        <div className="note">
          {quote.pendingUnits === 1 ? "1 unidad con precio pendiente" : `${quote.pendingUnits} unidades con precio pendiente`}. El local te confirmará el total.
        </div>
      )}
    </div>
  );
}

export function CartSheet({
  snapshot,
  lines,
  pickup,
  setPickup,
  onQuantity,
  onRemove,
  onSubmit,
  onClose,
  busy,
  serverError,
}: {
  snapshot: CatalogSnapshot;
  lines: CartLineInput[];
  pickup: PickupState;
  setPickup: (next: PickupState) => void;
  onQuantity: (index: number, quantity: number) => void;
  onRemove: (index: number) => void;
  onSubmit: () => void;
  onClose: () => void;
  busy: boolean;
  serverError: { field?: string; message: string } | null;
}) {
  const [fieldError, setFieldError] = useState<{ field: string; message: string } | null>(null);
  const quote = computeQuote(snapshot, lines, pickup.payment);
  const { profile, pickup: rules, timezone } = snapshot;
  const today = localNow(new Date(), timezone)[0];
  const shown = fieldError ?? (serverError?.field ? { field: serverError.field, message: serverError.message } : null);

  if (lines.length === 0) {
    return (
      <div className="pad empty">
        <Icon name="ShoppingBag" />
        <h2 id="dialog-title" style={{ padding: 0, marginTop: 14 }}>
          Tu pedido está vacío
        </h2>
        <p>Elegí algo rico para empezar.</p>
        <button className="pill" type="button" onClick={onClose}>
          Explorar catálogo
        </button>
      </div>
    );
  }

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const check = checkPickup({ date: pickup.date, time: pickup.time }, rules, timezone, new Date(), quote.lines.map((line) => line.product));
    if (!check.ok) {
      setFieldError({ field: check.field, message: check.message });
      return;
    }
    setFieldError(null);
    onSubmit();
  };

  return (
    <form className="pad" onSubmit={submit} noValidate>
      <h2 id="dialog-title">Mi pedido</h2>
      {quote.issues.length > 0 && (
        <div className="banner" role="alert">
          <Icon name="Info" />
          <div>
            Revisá estos productos antes de seguir:
            <ul>
              {quote.issues.map((issue) => (
                <li key={issue.key + issue.message}>{issue.message}</li>
              ))}
            </ul>
          </div>
        </div>
      )}
      {lines.map((line, index) => {
        const product = snapshot.products.find((item) => item.id === line.productId);
        if (!product) return null;
        const key = lineKey(snapshot.businessId, product, line.choiceIds);
        const resolved = quote.lines.find((item) => item.key === key);
        const detail = [product.presentation, ...(resolved?.chosen.map((c) => `${c.groupName} · ${c.name}`) ?? []), product.byRequest ? "Solo por encargo" : ""].filter(Boolean).join(" · ");
        return (
          <div className="cartline" key={key}>
            <Picture product={product} thumb />
            <div className="lineinfo">
              <div className="row">
                <b>{product.title}</b>
                <button className="bare" type="button" aria-label={`Quitar ${product.title}`} onClick={() => onRemove(index)}>
                  <Icon name="X" />
                </button>
              </div>
              <small>{detail}</small>
              <div className="row">
                <Stepper mini value={line.quantity} onChange={(next) => onQuantity(index, next)} label={product.title} />
                <b>{resolved?.lineCents != null ? money(resolved.lineCents) : "A consultar"}</b>
              </div>
            </div>
          </div>
        );
      })}

      <h3>Retiro en el local</h3>
      <small style={{ marginBottom: 14 }}>{[profile.address && `${profile.address}${profile.city ? `, ${profile.city.split(",")[0]}` : ""}`, profile.hoursText].filter(Boolean).join(" · ") || "Dirección y horario a confirmar con el local"}</small>
      <div className="split">
        <label>
          <span className="label">Fecha deseada</span>
          <input
            type="date"
            required
            min={today}
            value={pickup.date}
            aria-invalid={shown?.field === "date"}
            aria-describedby="pickup-error"
            onChange={(event) => setPickup({ ...pickup, date: event.target.value })}
          />
        </label>
        <label>
          <span className="label">Hora deseada</span>
          <input
            type="time"
            required
            min={rules.openFrom ?? undefined}
            max={rules.openTo ?? undefined}
            value={pickup.time}
            aria-invalid={shown?.field === "time"}
            aria-describedby="pickup-error"
            onChange={(event) => setPickup({ ...pickup, time: event.target.value })}
          />
        </label>
      </div>
      <p className="fielderror" id="pickup-error" role="alert">
        {shown?.message ?? ""}
      </p>
      <label>
        <span className="label">Aclaraciones (opcional)</span>
        <input type="text" maxLength={NOTE_MAX} placeholder="Algún detalle sobre tu pedido" value={pickup.note} onChange={(event) => setPickup({ ...pickup, note: event.target.value })} />
      </label>
      <h3>Forma de pago</h3>
      <div className="choices" role="radiogroup" aria-label="Forma de pago">
        {(
          [
            ["coordinate", "A coordinar"],
            ["cash", snapshot.discount ? `Efectivo · ${snapshot.discount.label}` : "Efectivo"],
          ] as const
        ).map(([value, label]) => (
          <label className="choice" key={value}>
            <input type="radio" name="pay" value={value} checked={pickup.payment === value} onChange={() => setPickup({ ...pickup, payment: value })} />
            <span>{label}</span>
          </label>
        ))}
      </div>
      <EstimateSummary quote={quote} snapshot={snapshot} />
      {serverError && !serverError.field && (
        <p className="fielderror" role="alert">
          {serverError.message}
        </p>
      )}
      <button type="submit" className="pill wide" disabled={busy || quote.issues.length > 0}>
        <Icon name="MessageCircle" /> {busy ? "Preparando…" : "Vista previa de WhatsApp"}
      </button>
      <button type="button" className="pill subtle wide" onClick={onClose}>
        Seguir eligiendo
      </button>
      <p className="muted">La fecha, los precios y la disponibilidad quedan sujetos a confirmación del local.</p>
    </form>
  );
}

/* ---------- WhatsApp preview ---------- */

export function WhatsAppPreview({
  snapshot,
  message,
  whatsapp,
  mode,
  onEdit,
}: {
  snapshot: CatalogSnapshot;
  message: string;
  whatsapp: WhatsappTarget | null;
  mode: MenuMode;
  onEdit: () => void;
}) {
  const [copied, setCopied] = useState<"" | "ok" | "select">("");
  const textRef = useRef<HTMLDivElement>(null);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message);
      setCopied("ok");
    } catch {
      const range = document.createRange();
      if (textRef.current) range.selectNodeContents(textRef.current);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      setCopied("select");
    }
  };
  return (
    <div className="pad">
      <h2 id="dialog-title">Así llega tu consulta</h2>
      <p className="muted">Vista previa de WhatsApp · {snapshot.name}</p>
      <div className="summary" ref={textRef}>
        {message}
      </div>
      <button className="pill wide" type="button" onClick={copy}>
        <Icon name="Copy" />
        {copied === "ok" ? "Mensaje copiado" : copied === "select" ? "Seleccionado · copiá el texto" : "Copiar mensaje"}
      </button>
      {mode === "live" && whatsapp && (
        <a className="pill wide whats" href={whatsapp.url} target="_blank" rel="noopener noreferrer">
          <Icon name="MessageCircle" />
          {whatsapp.withText ? "Abrir WhatsApp" : "Abrir el chat (pegá el mensaje)"}
        </a>
      )}
      <button className="pill subtle wide" type="button" onClick={onEdit}>
        Editar pedido
      </button>
      <p className="note">
        {mode === "live"
          ? "Vos decidís si enviarlo. Abrir WhatsApp no confirma ni reserva el pedido: el local te responde."
          : "Estás viendo una muestra. No se envió ningún mensaje ni se reservó el pedido."}
      </p>
    </div>
  );
}

/* ---------- Store sheet ---------- */

export function StoreSheet({ snapshot }: { snapshot: CatalogSnapshot }) {
  const { profile } = snapshot;
  return (
    <div className="pad">
      {snapshot.logo && (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="storelogo" alt={snapshot.name} src={snapshot.logo.src} width={96} height={96} />
      )}
      <div className="storeinfo">
        <h2 id="dialog-title">Nuestro local</h2>
        {profile.address && (
          <div className="row">
            <Icon name="MapPin" />
            <div>
              <b>{profile.address}</b>
              <small>{profile.city}</small>
            </div>
          </div>
        )}
        <div className="row">
          <Icon name="Clock3" />
          <div>
            <b>{profile.hoursText || "Horario a confirmar"}</b>
            <small>Horario de atención</small>
          </div>
        </div>
        {profile.storeLines.map((line) => (
          <div className="row" key={line.title}>
            <Icon name={line.icon} />
            <div>
              <b>{line.title}</b>
              <small>{line.note}</small>
            </div>
          </div>
        ))}
      </div>
      {profile.mapsUrl && (
        <a className="pill wide" target="_blank" rel="noopener noreferrer" href={profile.mapsUrl}>
          Ver en Google Maps
        </a>
      )}
      {profile.instagram && (
        <a className="pill subtle wide" target="_blank" rel="noopener noreferrer" href={`https://www.instagram.com/${profile.instagram}/`}>
          @{profile.instagram}
        </a>
      )}
    </div>
  );
}
