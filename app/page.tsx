"use client";

import Link from "next/link";
import { useEffect } from "react";
import { getEmployeeSession } from "@/lib/employeeSession";

export default function HomePage() {
  useEffect(() => {
    const session = getEmployeeSession();
    if (session) {
      window.location.replace(Number(session.nivel_jerarquia) === 4 ? "/dashboard" : "/ventas");
    }
  }, []);

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-slate-950 px-4 py-8 sm:px-8 sm:py-12">
      <div aria-hidden="true" className="pointer-events-none absolute -left-40 -top-40 h-[28rem] w-[28rem] rounded-full bg-sky-500/15 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-48 -right-32 h-[34rem] w-[34rem] rounded-full bg-amber-400/10 blur-3xl" />
      <section className="relative grid w-full max-w-6xl overflow-hidden rounded-[2rem] border border-white/10 bg-white shadow-2xl shadow-black/30 lg:grid-cols-[1.1fr_0.9fr]">
        <div className="relative overflow-hidden bg-gradient-to-br from-slate-900 via-slate-950 to-sky-950 p-7 text-white sm:p-12 lg:p-14">
          <div aria-hidden="true" className="absolute -right-24 -top-24 h-80 w-80 rounded-full border border-white/10" />
          <div aria-hidden="true" className="absolute -right-12 -top-12 h-56 w-56 rounded-full border border-amber-300/15" />
          <div className="relative">
            <div className="flex items-center gap-3">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-400 text-sm font-black text-slate-950 shadow-lg shadow-amber-950/30">MR</span>
              <div>
                <p className="font-bold tracking-tight">Moto Repuestos</p>
                <p className="text-xs text-slate-400">Punto de venta</p>
              </div>
            </div>
            <p className="mt-14 text-xs font-bold uppercase tracking-[0.22em] text-amber-300 sm:mt-20">Sistema para refacciones</p>
            <h1 className="mt-4 max-w-xl text-4xl font-black leading-[1.08] tracking-tight sm:text-6xl">
              Vende rápido.<br />Controla cada pieza.
            </h1>
            <p className="mt-6 max-w-lg text-base leading-7 text-slate-300">
              Una forma clara y sencilla de administrar inventario, cobrar y dar seguimiento a tu negocio de motocicletas.
            </p>
            <Link href="/login" className="mt-9 inline-flex min-h-12 items-center justify-center gap-3 rounded-xl bg-amber-400 px-6 py-3 text-sm font-bold text-slate-950 shadow-lg shadow-amber-950/20 transition hover:-translate-y-0.5 hover:bg-amber-300">
              Entrar al sistema <span aria-hidden="true">→</span>
            </Link>
          </div>
        </div>
        <div className="flex flex-col justify-center bg-slate-50 p-7 sm:p-12 lg:p-14">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-slate-500">Tu operación, organizada</p>
            <span className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[11px] font-bold text-emerald-800">LISTO PARA VENDER</span>
          </div>
          <div className="mt-8 grid grid-cols-2 gap-3">
            {[
              { number: "01", label: "Ventas en caja", detail: "Escanea y cobra", tone: "bg-sky-100 text-sky-800" },
              { number: "02", label: "Inventario", detail: "Stock actualizado", tone: "bg-amber-100 text-amber-900" },
              { number: "03", label: "Códigos", detail: "Búsqueda al instante", tone: "bg-indigo-100 text-indigo-800" },
              { number: "04", label: "Historial", detail: "Ventas registradas", tone: "bg-emerald-100 text-emerald-800" },
            ].map((item) => (
              <article key={item.number} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md sm:p-5">
                <span className={`inline-flex h-9 w-9 items-center justify-center rounded-xl text-xs font-black ${item.tone}`}>{item.number}</span>
                <h2 className="mt-4 font-bold text-slate-900">{item.label}</h2>
                <p className="mt-1 text-xs text-slate-500">{item.detail}</p>
              </article>
            ))}
          </div>
          <p className="mt-8 border-t border-slate-200 pt-5 text-xs leading-5 text-slate-500">
            Acceso seguro para el equipo. Las ventas confirmadas actualizan existencias y conservan el registro del vendedor.
          </p>
        </div>
      </section>
    </main>
  );
}
