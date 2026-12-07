"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  createPosSaleAction,
  getOpenCashCutAction,
  getPosProductsAction,
  type CashCutSummary,
  type PosProduct,
} from "@/components/actions/pos.actions";
import { useAppAlerts } from "@/components/AppAlerts";

type CartLine = { product: PosProduct; quantity: number };
type PaymentMethod = "efectivo" | "tarjeta" | "transferencia";
type PrintableTicket = {
  folio: number;
  total: number;
  recibido: number;
  cambio: number;
  vendedor: string;
  cliente: string;
  metodoPago: PaymentMethod;
  createdAt: string;
  lines: Array<{ nombre: string; sku: string; codigo_barras: string; cantidad: number; precio: number; importe: number }>;
};

const fieldClass =
  "w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-slate-900 outline-none focus:border-sky-600 focus:ring-4 focus:ring-sky-600/10";

function currency(value: number) {
  return new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(value);
}

function formatTicketDate(value: string) {
  return new Intl.DateTimeFormat("es-MX", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(value));
}

export default function SalesPage() {
  const [search, setSearch] = useState("");
  const [products, setProducts] = useState<PosProduct[]>([]);
  const [cashCut, setCashCut] = useState<CashCutSummary | null>(null);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("efectivo");
  const [amountReceived, setAmountReceived] = useState("0");
  const [customer, setCustomer] = useState("");
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [loadingCashCut, setLoadingCashCut] = useState(true);
  const [selling, setSelling] = useState(false);
  const [error, setError] = useState("");
  const [cashError, setCashError] = useState("");
  const [lastReceipt, setLastReceipt] = useState<{ folio: number; total: number; cambio: number } | null>(null);
  const [printableTicket, setPrintableTicket] = useState<PrintableTicket | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const { notify } = useAppAlerts();

  const loadProducts = useCallback(async (term = "") => {
    setLoadingProducts(true);
    setError("");
    try {
      setProducts(await getPosProductsAction({ search: term }));
    } catch (loadError: unknown) {
      setError(loadError instanceof Error ? loadError.message : "No se pudo cargar el catálogo.");
    } finally {
      setLoadingProducts(false);
    }
  }, []);

  const fetchCashCut = useCallback(() => getOpenCashCutAction(), []);

  const loadCashCut = useCallback(async () => {
    try {
      setCashCut(await fetchCashCut());
      setCashError("");
    } catch (loadError: unknown) {
      setCashError(loadError instanceof Error ? loadError.message : "No se pudo consultar la caja.");
      setCashCut(null);
    } finally {
      setLoadingCashCut(false);
    }
  }, [fetchCashCut]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadProducts(search);
    }, search ? 180 : 0);
    return () => window.clearTimeout(timer);
  }, [loadProducts, search]);

  useEffect(() => {
    let active = true;
    fetchCashCut()
      .then((result) => {
        if (active) {
          setCashCut(result);
          setCashError("");
        }
      })
      .catch((loadError: unknown) => {
        if (active) {
          setCashError(loadError instanceof Error ? loadError.message : "No se pudo consultar la caja.");
          setCashCut(null);
        }
      })
      .finally(() => {
        if (active) setLoadingCashCut(false);
      });
    return () => {
      active = false;
    };
  }, [fetchCashCut]);

  const total = useMemo(
    () => cart.reduce((sum, line) => sum + Math.round(line.product.precio * 100) * line.quantity, 0) / 100,
    [cart]
  );
  const received = paymentMethod === "efectivo" ? Number(amountReceived) || 0 : total;
  const change = Math.max(0, received - total);

  function addProduct(product: PosProduct) {
    setError("");
    setLastReceipt(null);
    setPrintableTicket(null);
    const existing = cart.find((line) => line.product.id === product.id);
    if (existing && existing.quantity >= product.stock_actual) {
      setError(`No hay más existencias de ${product.nombre}.`);
      return;
    }
    if (!existing && product.stock_actual < 1) {
      setError(`${product.nombre} no tiene existencia disponible.`);
      return;
    }
    setCart(existing
      ? cart.map((line) =>
          line.product.id === product.id ? { ...line, quantity: line.quantity + 1 } : line
        )
      : [...cart, { product, quantity: 1 }]);
    setSearch("");
    window.setTimeout(() => searchRef.current?.focus(), 0);
  }

  function addScannedProduct() {
    const code = search.trim().toLocaleLowerCase();
    if (!code) return;
    const match = products.find(
      (product) =>
        product.codigo_barras.toLocaleLowerCase() === code ||
        product.sku.toLocaleLowerCase() === code
    );
    if (match) {
      addProduct(match);
      return;
    }
    setError("No hay una coincidencia exacta para ese código o SKU. Selecciona un producto de los resultados.");
  }

  function updateQuantity(productId: string, value: number) {
    const line = cart.find((entry) => entry.product.id === productId);
    if (line && value > line.product.stock_actual) {
      setError(`Solo hay ${line.product.stock_actual} piezas disponibles de ${line.product.nombre}.`);
      return;
    }
    setCart(value <= 0
      ? cart.filter((entry) => entry.product.id !== productId)
      : cart.map((entry) => entry.product.id === productId ? { ...entry, quantity: value } : entry));
  }

  async function completeSale(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSelling(true);
    const customerAtSale = customer.trim();
    const paymentAtSale = paymentMethod;
    try {
      const receipt = await createPosSaleAction({
        items: cart.map((line) => ({ producto_id: line.product.id, cantidad: line.quantity })),
        metodo_pago: paymentMethod,
        recibido: received,
        cliente: customerAtSale,
      });
      setLastReceipt({ folio: receipt.folio, total: receipt.total, cambio: receipt.cambio });
      setPrintableTicket({
        folio: receipt.folio,
        total: receipt.total,
        recibido: receipt.recibido,
        cambio: receipt.cambio,
        vendedor: receipt.vendedor,
        cliente: customerAtSale,
        metodoPago: paymentAtSale,
        createdAt: receipt.createdAt,
        lines: receipt.lines,
      });
      notify({
        kind: "success",
        title: `Venta #${receipt.folio} registrada`,
        message: `Total ${currency(receipt.total)} · Cambio ${currency(receipt.cambio)}.`,
      });
      setCart([]);
      setAmountReceived("0");
      setCustomer("");
      window.setTimeout(() => window.print(), 400);
      await Promise.all([loadProducts(search), loadCashCut()]);
    } catch (saleError: unknown) {
      setError(saleError instanceof Error ? saleError.message : "No se pudo registrar la venta.");
    } finally {
      setSelling(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#f4f6fa] px-3 py-5 sm:px-6 sm:py-8 lg:px-8">
      <div className="mx-auto max-w-[1500px]">
        <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em] text-sky-800">
              <span className="h-2 w-2 rounded-full bg-emerald-500" /> Caja · Refacciones de motocicleta
            </p>
            <h1 className="mt-2 text-3xl font-black tracking-tight text-slate-950 sm:text-4xl">Ventas</h1>
            <p className="mt-1 text-sm text-slate-500">Escanea los productos o búscalos por nombre, SKU o código.</p>
          </div>
          <Link href="/ventas/historial" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 shadow-sm transition hover:border-slate-300 hover:bg-slate-50">
            <span aria-hidden="true">▤</span> Historial de ventas
          </Link>
        </header>

        {cashError ? <p role="alert" className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{cashError}</p> : null}
        {!cashError && !loadingCashCut && !cashCut ? (
          <div role="status" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
            <span><strong>La caja está cerrada.</strong> Abre un corte para poder registrar ventas.</span>
            <Link href="/caja/cortes" className="rounded-xl bg-amber-400 px-4 py-2 font-bold text-slate-950 transition hover:bg-amber-300">Abrir caja</Link>
          </div>
        ) : null}
        {cashCut ? (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
            <span><strong>Caja abierta · Corte #{cashCut.folio}</strong> · Efectivo esperado {currency(cashCut.efectivo_esperado)} · {cashCut.numero_ventas} ventas</span>
            <Link href="/caja/cortes" className="font-bold underline decoration-emerald-300 underline-offset-2">Ver corte</Link>
          </div>
        ) : null}

        {error ? <p role="alert" className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</p> : null}
        {lastReceipt ? (
          <div role="status" className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
            <span>Venta #{lastReceipt.folio} · Total: {currency(lastReceipt.total)} · Cambio: {currency(lastReceipt.cambio)}</span>
            <span className="flex items-center gap-3">
              <strong>Folio #{lastReceipt.folio}</strong>
              <button type="button" onClick={() => window.print()} className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-800">
                Imprimir ticket
              </button>
            </span>
          </div>
        ) : null}

        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_390px]">
          <section className="min-w-0 overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-sm">
            <div className="border-b border-slate-100 bg-white p-4 sm:p-5">
              <div className="mb-3 flex items-center justify-between gap-3">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">Catálogo</p>
                  <h2 className="mt-1 text-base font-bold text-slate-900">Encuentra una refacción</h2>
                </div>
                <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-500">{products.length} resultados</span>
              </div>
              <label htmlFor="sale-product-search" className="sr-only">Escanear código o buscar producto</label>
              <div className="flex gap-2">
                <input
                  ref={searchRef}
                  id="sale-product-search"
                  type="search"
                  value={search}
                  disabled={selling}
                  onChange={(event) => setSearch(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      addScannedProduct();
                    }
                  }}
                  placeholder="Lee el código de barras o escribe el nombre"
                  className={`${fieldClass} py-3.5`}
                />
                <button type="button" onClick={addScannedProduct} disabled={!search.trim() || selling} className="shrink-0 rounded-xl bg-slate-950 px-5 text-sm font-bold text-white transition hover:bg-sky-950 disabled:opacity-40">
                  Agregar
                </button>
              </div>
              <p className="mt-2 text-xs text-slate-500">Los lectores USB escriben el código y envían Enter. También puedes tocar un producto.</p>
            </div>

            {loadingProducts ? (
              <p className="p-8 text-center text-sm text-slate-500">Buscando en inventario...</p>
            ) : products.length === 0 ? (
              <div className="p-10 text-center">
                <p className="font-semibold text-slate-800">{search ? "No se encontraron coincidencias" : "No hay refacciones registradas"}</p>
                <p className="mt-1 text-sm text-slate-500">
                  {search ? "Revisa el código o el texto de búsqueda." : "Agrega productos desde el módulo de inventario."}
                </p>
                {!search ? <Link href="/productos" className="mt-4 inline-flex rounded-xl bg-sky-700 px-4 py-2.5 text-sm font-semibold text-white">Abrir inventario</Link> : null}
              </div>
            ) : (
              <div className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-3">
                {(search ? products : products.slice(0, 50)).map((product) => {
                  const cartLine = cart.find((line) => line.product.id === product.id);
                  const available = product.stock_actual - (cartLine?.quantity ?? 0);
                  return (
                    <button
                      type="button"
                      key={product.id}
                      disabled={available < 1 || selling}
                      onClick={() => addProduct(product)}
                      className="flex min-h-36 flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-sky-300 hover:shadow-md disabled:cursor-not-allowed disabled:bg-slate-50 disabled:opacity-60"
                    >
                      <span className="flex items-start gap-3">
                        {product.imagen_url ? (
                          <Image src={product.imagen_url} alt="" width={64} height={64} unoptimized className="h-16 w-16 shrink-0 rounded-lg border border-slate-200 object-cover" />
                        ) : (
                          <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-lg border border-dashed border-slate-300 text-[10px] text-slate-400">Sin foto</span>
                        )}
                        <span className="min-w-0">
                          <span className="block font-semibold text-slate-900">{product.nombre}</span>
                          <span className="mt-1 block text-xs text-slate-500">{product.marca || "Sin marca"} · SKU {product.sku}</span>
                          <span className="mt-1 block break-all font-mono text-[11px] text-slate-400">{product.codigo_barras}</span>
                        </span>
                      </span>
                      <span className="mt-4 flex items-end justify-between gap-2">
                        <strong className="text-lg text-sky-800">{currency(product.precio)}</strong>
                        <span className={`text-xs font-semibold ${available <= product.stock_minimo ? "text-amber-700" : "text-slate-500"}`}>
                          {available} disponibles
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          <aside className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-lg shadow-slate-900/5 lg:sticky lg:top-24">
            <div className="flex items-center justify-between border-b border-slate-100 bg-white px-5 py-4">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-sm font-black text-amber-900">CA</span>
                <span>
                <h2 className="font-bold text-slate-950">Venta actual</h2>
                <p className="text-xs text-slate-500">{cart.reduce((sum, line) => sum + line.quantity, 0)} piezas en carrito</p>
                </span>
              </div>
              {cart.length ? <button type="button" disabled={selling} onClick={() => { setCart([]); setAmountReceived("0"); }} className="text-xs font-semibold text-rose-700 hover:underline disabled:opacity-40">Vaciar</button> : null}
            </div>

            <div className="max-h-[40vh] min-h-28 divide-y divide-slate-100 overflow-y-auto px-4">
              {cart.length === 0 ? (
                <p className="py-9 text-center text-sm text-slate-500">Escanea o selecciona productos para comenzar.</p>
              ) : cart.map(({ product, quantity }) => (
                <div key={product.id} className="py-3">
                  <div className="flex justify-between gap-3">
                    <p className="text-sm font-semibold text-slate-800">{product.nombre}</p>
                    <span className="shrink-0 text-sm font-semibold text-slate-800">{currency(Math.round(product.precio * 100) * quantity / 100)}</span>
                  </div>
                  <div className="mt-2 flex items-center justify-between">
                    <p className="text-xs text-slate-500">{currency(product.precio)} c/u</p>
                    <div className="flex items-center gap-2">
                      <button type="button" aria-label={`Quitar una unidad de ${product.nombre}`} disabled={selling} onClick={() => updateQuantity(product.id, quantity - 1)} className="h-8 w-8 rounded-lg border border-slate-200 text-lg text-slate-700 disabled:opacity-40">−</button>
                      <span className="min-w-6 text-center text-sm font-semibold">{quantity}</span>
                      <button type="button" aria-label={`Agregar una unidad de ${product.nombre}`} onClick={() => updateQuantity(product.id, quantity + 1)} disabled={quantity >= product.stock_actual || selling} className="h-8 w-8 rounded-lg border border-slate-200 text-lg text-slate-700 disabled:opacity-40">+</button>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <form onSubmit={completeSale} className="space-y-4 border-t border-slate-100 p-4">
              <label className="block text-xs font-semibold text-slate-600">Cliente (opcional)
              <input value={customer} disabled={selling} onChange={(event) => setCustomer(event.target.value)} maxLength={120} className={`${fieldClass} mt-1.5 py-2.5`} placeholder="Nombre del cliente" />
              </label>
              <label className="block text-xs font-semibold text-slate-600">Método de pago
              <select value={paymentMethod} disabled={selling} onChange={(event) => setPaymentMethod(event.target.value as PaymentMethod)} className={`${fieldClass} mt-1.5 py-2.5`}>
                  <option value="efectivo">Efectivo</option>
                  <option value="tarjeta">Tarjeta (captura manual)</option>
                  <option value="transferencia">Transferencia</option>
                </select>
              </label>
              {paymentMethod === "efectivo" ? (
                <label className="block text-xs font-semibold text-slate-600">Efectivo recibido
                  <input type="number" min={total} step="0.01" value={amountReceived} disabled={selling} onChange={(event) => setAmountReceived(event.target.value)} className={`${fieldClass} mt-1.5 py-2.5`} />
                </label>
              ) : null}
              <div className="rounded-2xl bg-slate-950 px-4 py-4 text-white">
                <div className="flex justify-between text-xs font-medium text-slate-400"><span>Subtotal</span><span>{currency(total)}</span></div>
                <div className="mt-2 flex items-end justify-between"><span className="text-sm font-semibold text-slate-300">Total a cobrar</span><span className="text-2xl font-black tracking-tight text-white">{currency(total)}</span></div>
                {paymentMethod === "efectivo" ? <div className="mt-3 flex justify-between border-t border-white/10 pt-2 text-sm font-semibold text-emerald-300"><span>Cambio</span><span>{currency(change)}</span></div> : null}
              </div>
              <button type="submit" disabled={!cart.length || selling || received < total || loadingCashCut || !cashCut || Boolean(cashError)} className="min-h-12 w-full rounded-xl bg-amber-400 px-4 py-3 text-sm font-black text-slate-950 shadow-sm transition hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-50">
                {selling ? "Registrando venta..." : `Cobrar ${currency(total)}`}
              </button>
              <p className="text-center text-[11px] leading-4 text-slate-500">El cobro registra la venta y descuenta existencias en una sola operación.</p>
            </form>
          </aside>
        </div>
      </div>
      {printableTicket ? (
        <div className="ticket-print-root" aria-hidden="true">
          <article className="print-ticket">
            <header className="ticket-center">
              <p className="ticket-brand">MOTO REPUESTOS</p>
              <p>Refacciones para motocicleta</p>
              <p className="ticket-strong">Ticket de venta</p>
            </header>
            <div className="ticket-divider" />
            <p>Folio: <strong>#{printableTicket.folio}</strong></p>
            <p>Fecha: {formatTicketDate(printableTicket.createdAt)}</p>
            <p>Atendió: {printableTicket.vendedor}</p>
            {printableTicket.cliente ? <p>Cliente: {printableTicket.cliente}</p> : null}
            <div className="ticket-divider" />
            {printableTicket.lines.map((line, index) => (
              <section key={`${line.sku}-${index}`} className="ticket-line">
                <p className="ticket-item-name">{line.nombre}</p>
                <p className="ticket-item-meta">SKU {line.sku} · {line.cantidad} × {currency(line.precio)}</p>
                <p className="ticket-row"><span>Importe</span><strong>{currency(line.importe)}</strong></p>
              </section>
            ))}
            <div className="ticket-divider" />
            <p className="ticket-row ticket-strong"><span>Total</span><span>{currency(printableTicket.total)}</span></p>
            <p className="ticket-row"><span>Pago</span><span className="ticket-capitalize">{printableTicket.metodoPago}</span></p>
            {printableTicket.metodoPago === "efectivo" ? (
              <>
                <p className="ticket-row"><span>Recibido</span><span>{currency(printableTicket.recibido)}</span></p>
                <p className="ticket-row"><span>Cambio</span><span>{currency(printableTicket.cambio)}</span></p>
              </>
            ) : null}
            <div className="ticket-divider" />
            <p className="ticket-center ticket-thanks">¡Gracias por su compra!</p>
          </article>
        </div>
      ) : null}
    </main>
  );
}
