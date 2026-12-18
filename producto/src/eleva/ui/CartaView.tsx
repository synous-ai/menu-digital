"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import "./carta.css";
import "./carta-extra.css";
import {
  buildCards,
  cardFromCents,
  cardMatches,
  cardPrice,
  type CatalogCard,
  type CatalogSnapshot,
  type MenuMode,
} from "../domain/catalog";
import type { WhatsappTarget } from "../domain/inquiry";
import { computeQuote } from "../domain/quote";
import { themeStyle } from "../domain/theme";
import { Icon } from "./Icon";
import { CartSheet, money, Picture, ProductSheet, StoreSheet, WhatsAppPreview, type PickupState } from "./Sheets";
import { useStoredCart } from "./useStoredCart";

type Dialog =
  | { kind: "product"; card: CatalogCard; productId: string }
  | { kind: "cart" }
  | { kind: "preview"; message: string; whatsapp: WhatsappTarget | null }
  | { kind: "store" }
  | null;

type Order = "popular" | "low" | "high" | "alpha";
const ORDERS: Record<Order, string> = { popular: "Destacados", low: "Menor precio", high: "Mayor precio", alpha: "Alfabético" };

export function CartaView({ snapshot, mode, env, previewNotice }: { snapshot: CatalogSnapshot; mode: MenuMode; env: string; previewNotice?: string }) {
  const cards = useMemo(() => buildCards(snapshot.products), [snapshot.products]);
  const cart = useStoredCart(snapshot, env);
  const [category, setCategory] = useState("Todo");
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [favOnly, setFavOnly] = useState(false);
  const [order, setOrder] = useState<Order>("popular");
  const [slide, setSlide] = useState(0);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [pickup, setPickup] = useState<PickupState>({ date: "", time: "", payment: "coordinate", note: "" });
  const [busy, setBusy] = useState(false);
  const [serverError, setServerError] = useState<{ field?: string; message: string } | null>(null);
  const [toast, setToast] = useState("");
  const [online, setOnline] = useState(true);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const catalogRef = useRef<HTMLElement>(null);

  const featured = snapshot.featured.filter((item) => snapshot.products.some((product) => product.id === item.productId));
  const slideItem = featured[slide % Math.max(1, featured.length)];
  const slideProduct = slideItem ? snapshot.products.find((product) => product.id === slideItem.productId) : undefined;
  const quote = computeQuote(snapshot, cart.lines, pickup.payment);

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  useEffect(() => {
    const element = dialogRef.current;
    if (!element) return;
    if (dialog && !element.open) element.showModal();
    if (!dialog && element.open) element.close();
    if (dialog) element.scrollTop = 0;
  }, [dialog]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 1900);
    return () => clearTimeout(timer);
  }, [toast]);

  const visible = useMemo(() => {
    const list = cards.filter(
      (card) =>
        (category === "Todo" || card.lead.category === category) &&
        (!favOnly || cart.favorites.includes(card.lead.id)) &&
        cardMatches(card, query),
    );
    if (order === "alpha") list.sort((a, b) => a.lead.title.localeCompare(b.lead.title, "es"));
    if (order === "low" || order === "high") {
      const sign = order === "high" ? -1 : 1;
      list.sort((a, b) => {
        const pa = cardFromCents(a);
        const pb = cardFromCents(b);
        if (pa === null) return pb === null ? 0 : 1;
        if (pb === null) return -1;
        return (pa - pb) * sign;
      });
    }
    return list;
  }, [cards, category, favOnly, cart.favorites, query, order]);

  const goCatalog = () => catalogRef.current?.scrollIntoView({ block: "start" });
  const openProduct = (productId: string) => {
    const card = cards.find((item) => item.members.some((member) => member.id === productId));
    if (card) setDialog({ kind: "product", card, productId });
  };
  const resetFilters = () => {
    setCategory("Todo");
    setFavOnly(false);
    setQuery("");
    setSearchOpen(false);
  };

  const requestInquiry = async () => {
    setBusy(true);
    setServerError(null);
    try {
      const response = await fetch(`/m/${encodeURIComponent(snapshot.slug)}/consulta`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lines: cart.lines, ...pickup, draft: mode === "preview" }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        const issues = Array.isArray(data.issues) ? data.issues.map((issue: { message: string }) => issue.message).join(" ") : "";
        setServerError({ field: data.field, message: [data.error, issues].filter(Boolean).join(" ") || "No pudimos preparar la consulta." });
        return;
      }
      setDialog({ kind: "preview", message: data.message, whatsapp: data.whatsapp ?? null });
    } catch {
      setServerError({ message: "Sin conexión. Revisá tu internet y volvé a intentar." });
    } finally {
      setBusy(false);
    }
  };

  const floatLabel = quote.amountKind === "none" ? "Consultar" : money(quote.totalCents);
  const { profile } = snapshot;

  return (
    <div className="carta" style={themeStyle(snapshot.theme) as React.CSSProperties}>
      {!online && <div className="offline" role="status">Sin conexión: los precios pueden no estar actualizados.</div>}
      {previewNotice && (
        <div className="previewbar" role="status">
          {previewNotice}
        </div>
      )}
      {profile.benefitText && (
        <div className="benefit">
          <Icon name="Sun" />
          {profile.benefitText}
          <Icon name="Sun" />
        </div>
      )}
      <header>
        <div className="wrap row head">
          <button className="brand row" type="button" aria-label={`${snapshot.name}, inicio`} onClick={() => { resetFilters(); window.scrollTo(0, 0); }}>
            {snapshot.logo && (
              <span className="mark">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={snapshot.logo.src} alt="" width={45} height={53} />
              </span>
            )}
            {snapshot.name}
          </button>
          <nav className="row">
            <button type="button" className="navsel" onClick={() => { resetFilters(); window.scrollTo(0, 0); }}>
              Catálogo
            </button>
            <button type="button" onClick={() => setDialog({ kind: "store" })}>
              Nuestro local
            </button>
          </nav>
          <div className="row actions">
            <button className="bare" type="button" aria-label="Buscar productos" onClick={() => { resetFilters(); setSearchOpen(true); goCatalog(); setTimeout(() => searchRef.current?.focus({ preventScroll: true }), 0); }}>
              <Icon name="Search" />
            </button>
            <button className={`bare ${favOnly ? "liked" : ""}`} type="button" aria-label="Mis favoritos" aria-pressed={favOnly} onClick={() => { const next = !favOnly; resetFilters(); setFavOnly(next); goCatalog(); }}>
              <Icon name="Heart" />
              {cart.favorites.length > 0 && <b id="favdot" />}
            </button>
            <button className="pill" id="cart" type="button" aria-label={`Mi pedido, ${quote.units} unidades`} onClick={() => setDialog({ kind: "cart" })}>
              <Icon name="ShoppingBag" />
              <span>Mi pedido</span>
              <strong>{quote.units}</strong>
            </button>
          </div>
        </div>
      </header>

      <main className="wrap">
        {cart.changes.length > 0 && (
          <div className="banner" role="status">
            <Icon name="Info" />
            <div>
              La carta se actualizó desde tu última visita.
              <ul>
                {cart.changes.map((change) => (
                  <li key={change}>{change}</li>
                ))}
              </ul>
            </div>
            <button type="button" onClick={cart.dismissChanges}>
              Entendido
            </button>
          </div>
        )}
        {slideItem && slideProduct && (
          <section className="hero" aria-label="Productos destacados">
            <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true">
              <defs>
                <clipPath id="curve" clipPathUnits="objectBoundingBox">
                  <path d="M.113,0 C.17,.32 -.06,.57 .06,1 H1 V0 Z" />
                </clipPath>
              </defs>
            </svg>
            <div className="heroart" onClick={() => openProduct(slideProduct.id)}>
              {slideProduct.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={slideProduct.image.src} alt={slideProduct.title} fetchPriority="high" width={1200} height={900} style={{ objectPosition: `50% ${slideItem.focusY}%` }} />
              ) : (
                <div className="nophoto">
                  <Icon name="Cake" />
                </div>
              )}
            </div>
            <svg className="waves" viewBox="0 0 330 140" fill="none" aria-hidden="true" stroke="currentColor" strokeLinecap="round" strokeWidth="3.3">
              <path d="M1 92C72 20 135 151 232 53S315 -7 330 6M1 113C72 41 135 172 232 74S315 14 330 27M1 134C72 62 135 193 232 95S315 35 330 48" />
            </svg>
            <div className="herobody">
              <div className="eyebrow row">
                <Icon name={slideItem.icon} />
                {slideItem.eyebrow}
              </div>
              <h1>
                {slideItem.headline.split("\n").map((part, index) => (
                  <span key={index}>
                    {index > 0 && <br />}
                    {part}
                  </span>
                ))}
              </h1>
              <div className="row heroactions">
                <button className="pill" type="button" onClick={() => openProduct(slideProduct.id)}>
                  Ver producto
                </button>
                <b>{slideProduct.paused ? "Pausado" : money(slideProduct.priceCents)}</b>
              </div>
            </div>
            {featured.length > 1 && (
              <>
                <div className="row heronav">
                  <button className="round" type="button" aria-label="Destacado anterior" onClick={() => setSlide((slide + featured.length - 1) % featured.length)}>
                    <Icon name="ChevronLeft" />
                  </button>
                  <button className="round" type="button" aria-label="Destacado siguiente" onClick={() => setSlide((slide + 1) % featured.length)}>
                    <Icon name="ChevronRight" />
                  </button>
                </div>
                <div className="row dots">
                  {featured.map((item, index) => (
                    <button key={item.productId} type="button" aria-label={`Ver ${item.headline.replace("\n", " ")}`} aria-current={index === slide} onClick={() => setSlide(index)}>
                      <span />
                    </button>
                  ))}
                </div>
              </>
            )}
          </section>
        )}
        {profile.address && (
          <div className="location">
            <button className="row" type="button" onClick={() => setDialog({ kind: "store" })}>
              <Icon name="MapPin" />
              {profile.address}
              {profile.city ? `, ${profile.city.split(",")[0]}` : ""} <Icon name="ChevronDown" />
            </button>
          </div>
        )}

        <section id="catalog" ref={catalogRef}>
          <div className="row titles">
            <h2>{favOnly ? "Mis favoritos" : query ? "Resultados" : "Nuestro catálogo"}</h2>
            <label className="sort row">
              <Icon name="ArrowUpDown" />
              <span>{ORDERS[order]}</span>
              <Icon name="ChevronDown" />
              <select aria-label="Ordenar productos" value={order} onChange={(event) => setOrder(event.target.value as Order)}>
                {Object.entries(ORDERS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {searchOpen && (
            <div className="row find">
              <Icon name="Search" />
              <input ref={searchRef} type="search" autoComplete="off" placeholder="Buscá por producto o ingrediente" aria-label="Producto o ingrediente" value={query} onChange={(event) => setQuery(event.target.value)} />
              <button type="button" className="bare" aria-label="Cerrar búsqueda" onClick={() => { setQuery(""); setSearchOpen(false); }}>
                <Icon name="X" />
              </button>
            </div>
          )}
          {snapshot.categories.length > 0 && (
            <div className="row categories" role="toolbar" aria-label="Categorías">
              {[{ name: "Todo", icon: "LayoutGrid" }, ...snapshot.categories].map((item) => (
                <button key={item.name} type="button" className="cat" aria-pressed={category === item.name} onClick={() => setCategory(item.name)}>
                  <Icon name={item.icon} />
                  {item.name}
                </button>
              ))}
            </div>
          )}
          <div className="sr" aria-live="polite">
            {visible.length} productos
          </div>
          <div className="grid">
            {visible.map((card, index) => (
              <ProductCard
                key={card.lead.id}
                card={card}
                liked={cart.favorites.includes(card.lead.id)}
                onLike={() => cart.toggleFavorite(card.lead.id)}
                onOpen={() => openProduct(card.lead.id)}
                priority={index === 0 && !slideItem}
              />
            ))}
            {visible.length === 0 && (
              <div className="empty">
                <Icon name={favOnly ? "Heart" : "Search"} />
                <h3>{favOnly && cart.favorites.length === 0 ? "Todavía no guardaste favoritos" : "No encontramos productos"}</h3>
                <p>{favOnly && cart.favorites.length === 0 ? "Tocá el corazón en los productos que te gustan." : "Probá con otra categoría o buscá por sabor."}</p>
                <button className="pill" type="button" onClick={resetFilters}>
                  Ver todo
                </button>
              </div>
            )}
          </div>
        </section>
      </main>

      <footer>
        <div className="wrap row">
          <div>
            <b>
              {snapshot.name}
              {profile.city ? ` · ${profile.city.split(",")[0]}` : ""}
            </b>
            <small>{profile.tagline}</small>
          </div>
          {(profile.address || profile.hoursText) && (
            <button type="button" className="row" onClick={() => setDialog({ kind: "store" })}>
              <Icon name="MapPin" />
              {[profile.address, profile.hoursText].filter(Boolean).join(" · ")}
            </button>
          )}
          <span>{profile.footerNote}</span>
        </div>
      </footer>

      {quote.units > 0 && (
        <button id="floatcart" className="pill" type="button" onClick={() => setDialog({ kind: "cart" })}>
          <Icon name="ShoppingBag" />
          Ver pedido ({quote.units}) <b>{floatLabel}</b>
        </button>
      )}

      <dialog
        ref={dialogRef}
        aria-labelledby="dialog-title"
        className={dialog && dialog.kind !== "product" ? "sheet" : ""}
        onClose={() => setDialog(null)}
        onClick={(event) => {
          if (event.target === dialogRef.current) {
            const rect = dialogRef.current.getBoundingClientRect();
            if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) setDialog(null);
          }
        }}
      >
        {dialog && (
          <button type="button" className="round hide" aria-label="Cerrar" onClick={() => setDialog(null)}>
            <Icon name="X" />
          </button>
        )}
        {dialog?.kind === "product" && (
          <ProductSheet
            key={dialog.productId}
            card={dialog.card}
            initialId={dialog.productId}
            onAdd={(line, title) => {
              const problem = cart.add(line);
              if (!problem) {
                setDialog(null);
                setToast(`${title} · agregado al pedido`);
              }
              return problem;
            }}
          />
        )}
        {dialog?.kind === "cart" && (
          <CartSheet
            snapshot={snapshot}
            lines={cart.lines}
            pickup={pickup}
            setPickup={(next) => {
              setPickup(next);
              setServerError(null);
            }}
            onQuantity={cart.setQuantity}
            onRemove={cart.remove}
            onSubmit={requestInquiry}
            onClose={() => setDialog(null)}
            busy={busy}
            serverError={serverError}
          />
        )}
        {dialog?.kind === "preview" && (
          <WhatsAppPreview snapshot={snapshot} message={dialog.message} whatsapp={dialog.whatsapp} mode={mode} onEdit={() => setDialog({ kind: "cart" })} />
        )}
        {dialog?.kind === "store" && <StoreSheet snapshot={snapshot} />}
      </dialog>
      <div className={`toast ${toast ? "show" : ""}`} role="status">
        {toast}
      </div>
    </div>
  );
}

function ProductCard({ card, liked, onLike, onOpen, priority }: { card: CatalogCard; liked: boolean; onLike: () => void; onOpen: () => void; priority: boolean }) {
  const price = cardPrice(card);
  const allByRequest = card.members.every((member) => member.byRequest);
  return (
    <article className="item">
      <div className="pict">
        <Picture product={card.lead} thumb priority={priority} />
        <button type="button" className={`round ${liked ? "liked" : ""}`} aria-pressed={liked} aria-label={`Favorito · ${card.lead.title}`} onClick={onLike}>
          <Icon name="Heart" />
        </button>
        {price.kind === "paused" ? (
          <span className="tag">Pausado</span>
        ) : (
          allByRequest && (
            <span className="tag">
              <Icon name="Clock3" />
              Por encargo
            </span>
          )
        )}
      </div>
      <div className="cardinfo">
        <h3>
          <button type="button" onClick={onOpen}>
            {card.lead.title}
          </button>
        </h3>
        <small>{card.members.length > 1 ? "Ver opciones" : card.lead.presentation || card.lead.category}</small>
        <div className="cost">
          {price.kind === "paused" ? "Sin disponibilidad" : price.kind === "quote" ? "Consultar precio" : `${price.from ? "Desde " : ""}${money(price.cents)}`}
        </div>
        <button type="button" className="add" aria-label={`Elegir ${card.lead.title}`} onClick={onOpen}>
          <Icon name="Plus" />
        </button>
      </div>
    </article>
  );
}
