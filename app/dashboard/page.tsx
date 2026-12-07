"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getPosOverviewAction, type PosOverview } from "@/components/actions/pos.actions";

function currency(value: number) {
  return new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(value);
}

export default function DashboardPage() {
  const [overview, setOverview] = useState<PosOverview | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    getPosOverviewAction()
      .then((result) => {
        if (active) setOverview(result);
      })
      .catch((loadError: unknown) => {
        if (active) setError(loadError instanceof Error ? loadError.message : "No se pudo cargar el resumen.");
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <main className="min-h-screen bg-[#f4f6fa] px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-7">
        <section className="relative isolate overflow-hidden rounded-[2rem] bg-gradient-to-br from-slate-950 via-slate-900 to-sky-950 px-6 py-8 text-white shadow-xl shadow-slate-900/10 sm:px-10 sm:py-10">
          <div aria-hidden="true" className="absolute -right-20 -top-32 -z-10 h-96 w-96 rounded-full border border-white/10" />
          <div aria-hidden="true" className="absolute -right-4 -top-20 -z-10 h-72 w-72 rounded-full border border-amber-300/15" />
          <div className="relative z-10 flex flex-wrap items-end justify-between gap-8">
            <div>
              <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-amber-300">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> Panel operativo
              </span>
              <h1 className="mt-4 text-3xl font-black tracking-tight sm:text-5xl">Tu operación,<br className="sm:hidden" /> bajo control.</h1>
              <p className="mt-3 max-w-xl text-sm leading-6 text-slate-300 sm:text-base">
                Administra refacciones, consulta existencias y registra las ventas del día en un solo lugar.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link href="/productos" className="inline-flex min-h-12 items-center justify-center rounded-xl border border-white/20 bg-white/5 px-5 py-3 text-sm font-bold text-white transition hover:bg-white/10">
                Ver inventario
              </Link>
              <Link href="/ventas" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-amber-400 px-6 py-3 text-sm font-bold text-slate-950 shadow-lg shadow-black/15 transition hover:-translate-y-0.5 hover:bg-amber-300">
                Abrir caja <span aria-hidden="true">→</span>
              </Link>
            </div>
          </div>
        </section>

        {error ? <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</p> : null}

        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[
            { label: "Productos activos", value: overview ? overview.productos_activos.toLocaleString("es-MX") : "—", hint: "Refacciones disponibles", icon: "01", tone: "bg-sky-100 text-sky-800", valueTone: "text-slate-950" },
            { label: "Unidades en inventario", value: overview ? overview.unidades_en_stock.toLocaleString("es-MX") : "—", hint: "Piezas registradas", icon: "02", tone: "bg-indigo-100 text-indigo-800", valueTone: "text-slate-950" },
            { label: "Existencias bajas", value: overview ? overview.stock_bajo.toLocaleString("es-MX") : "—", hint: "En o debajo del mínimo", icon: "03", tone: "bg-amber-100 text-amber-900", valueTone: "text-amber-800" },
            { label: "Ventas de hoy", value: overview ? currency(overview.total_ventas_hoy) : "—", hint: `${overview?.ventas_hoy ?? 0} operaciones`, icon: "04", tone: "bg-emerald-100 text-emerald-800", valueTone: "text-emerald-800" },
          ].map((item) => (
            <article key={item.label} className="group relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
              <div className="flex items-start justify-between gap-3">
                <p className="text-sm font-semibold text-slate-500">{item.label}</p>
                <span className={`flex h-9 w-9 items-center justify-center rounded-xl text-[10px] font-black ${item.tone}`}>{item.icon}</span>
              </div>
              <p className={`mt-4 text-3xl font-black tracking-tight ${item.valueTone}`}>{item.value}</p>
              <p className="mt-1 text-xs text-slate-500">{item.hint}</p>
            </article>
          ))}
        </section>

        <section>
          <div className="mb-4 flex items-end justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-slate-500">Accesos directos</p>
              <h2 className="mt-1 text-xl font-bold text-slate-950">¿Qué necesitas hacer?</h2>
            </div>
          </div>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {[
              { href: "/ventas", label: "OPERACIÓN", title: "Registrar venta", detail: "Escanea productos y cobra desde caja.", symbol: "V", tone: "bg-amber-100 text-amber-900" },
              { href: "/caja/cortes", label: "CAJA", title: "Cortes de caja", detail: "Abre turno, registra movimientos y realiza el cierre.", symbol: "$", tone: "bg-emerald-100 text-emerald-900" },
              { href: "/productos", label: "ALMACÉN", title: "Ver inventario", detail: "Consulta precios y niveles de existencia.", symbol: "I", tone: "bg-sky-100 text-sky-900" },
              { href: "/ventas/historial", label: "CONTROL", title: "Historial de ventas", detail: "Revisa operaciones, productos y vendedores.", symbol: "H", tone: "bg-indigo-100 text-indigo-900" },
            ].map((item) => (
              <Link key={item.href} href={item.href} className="group rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm transition hover:-translate-y-1 hover:border-sky-200 hover:shadow-lg">
                <span className={`flex h-11 w-11 items-center justify-center rounded-xl text-sm font-black ${item.tone}`}>{item.symbol}</span>
                <p className="mt-5 text-[10px] font-bold tracking-[0.16em] text-slate-400">{item.label}</p>
                <h3 className="mt-1 text-lg font-bold text-slate-950">{item.title}</h3>
                <p className="mt-2 min-h-10 text-sm leading-5 text-slate-500">{item.detail}</p>
                <span className="mt-4 inline-flex items-center gap-2 text-sm font-bold text-slate-900 transition group-hover:gap-3">Abrir módulo <span aria-hidden="true">→</span></span>
              </Link>
            ))}
          </div>
        </section>

        <p className="rounded-2xl border border-slate-200/80 bg-white/70 px-4 py-3 text-xs leading-5 text-slate-500">
          Las operaciones se guardan en la base de datos de forma transaccional. El importe de venta registra el método de pago, pero no procesa pagos con tarjeta ni genera CFDI.
        </p>
      </div>
    </main>
  );
}
