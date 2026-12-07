"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getPosSalesAction, type PosSaleWithLines } from "@/components/actions/pos.actions";

function currency(value: number) {
  return new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(value);
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("es-MX", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

export default function SalesHistoryPage() {
  const [sales, setSales] = useState<PosSaleWithLines[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    getPosSalesAction()
      .then((result) => {
        if (active) setSales(result);
      })
      .catch((loadError: unknown) => {
        if (active) {
          setError(loadError instanceof Error ? loadError.message : "No se pudo cargar el historial.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const revenue = sales.reduce((total, sale) => total + sale.total, 0);

  return (
    <main className="min-h-screen bg-[#f4f6fa] px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <header className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-sky-800">Control de caja · Reportes</p>
            <h1 className="mt-2 text-3xl font-black tracking-tight text-slate-950 sm:text-4xl">Historial de ventas</h1>
            <p className="mt-2 text-sm text-slate-600">Consulta las últimas 100 operaciones confirmadas.</p>
          </div>
          <Link href="/ventas" className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-slate-950 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-sky-950"><span aria-hidden="true">←</span> Volver a caja</Link>
        </header>

        {error ? <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</p> : null}
        <section className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
            <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Ventas recientes</p>
            <p className="mt-3 text-3xl font-black tracking-tight text-slate-950">{sales.length}</p>
          </div>
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
            <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Total de la lista</p>
            <p className="mt-3 text-3xl font-black tracking-tight text-slate-950">{currency(revenue)}</p>
          </div>
        </section>

        <section className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-sm">
          {loading ? (
            <p className="p-8 text-center text-sm text-slate-500">Cargando ventas...</p>
          ) : sales.length === 0 ? (
            <p className="p-10 text-center text-sm text-slate-500">Todavía no hay ventas registradas.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {sales.map((sale) => (
                <details key={sale.id} className="group">
                  <summary className="grid cursor-pointer list-none gap-2 px-4 py-4 transition hover:bg-sky-50/50 sm:grid-cols-[1fr_1.5fr_1fr_1fr_auto] sm:items-center sm:px-6">
                    <span className="font-bold text-slate-950">Folio <span className="text-sky-800">#{sale.folio}</span></span>
                    <span className="text-sm text-slate-600">{formatDate(sale.created_at)}</span>
                    <span className="text-sm text-slate-600">{sale.cliente || "Público en general"}</span>
                    <span className="text-sm capitalize text-slate-600">{sale.metodo_pago}</span>
                    <span className="text-right font-bold text-slate-950">{currency(sale.total)}</span>
                  </summary>
                  <div className="border-t border-slate-100 bg-slate-50/70 px-4 py-4 sm:px-6">
                    <div className="mb-3 flex flex-wrap justify-between gap-2 text-xs text-slate-500">
                      <span>Atendió: {sale.vendido_por}</span>
                      <span>Recibido: {currency(sale.recibido)} · Cambio: {currency(sale.cambio)}</span>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[500px] text-left text-sm">
                        <thead className="text-xs uppercase tracking-wide text-slate-500">
                          <tr>
                            <th className="py-2 font-semibold">Producto</th>
                            <th className="py-2 font-semibold">SKU</th>
                            <th className="py-2 text-right font-semibold">Cantidad</th>
                            <th className="py-2 text-right font-semibold">Precio</th>
                            <th className="py-2 text-right font-semibold">Importe</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                          {sale.detalles.map((detail) => (
                            <tr key={detail.id}>
                              <td className="py-2 pr-3 font-medium text-slate-800">{detail.nombre_producto}</td>
                              <td className="py-2 pr-3 font-mono text-xs text-slate-500">{detail.sku}</td>
                              <td className="py-2 text-right text-slate-700">{detail.cantidad}</td>
                              <td className="py-2 text-right text-slate-700">{currency(detail.precio_unitario)}</td>
                              <td className="py-2 text-right font-semibold text-slate-900">{currency(detail.total_linea)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </details>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
