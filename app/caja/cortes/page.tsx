"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  addCashMovementAction,
  closeCashCutAction,
  getCashRegisterDataAction,
  openCashCutAction,
  type CashRegisterData,
  type ClosedCashCut,
} from "@/components/actions/pos.actions";
import { useAppAlerts } from "@/components/AppAlerts";

const fieldClass =
  "mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-slate-900 outline-none transition focus:border-sky-600 focus:ring-4 focus:ring-sky-600/10 disabled:cursor-not-allowed disabled:bg-slate-100";

function currency(value: number) {
  return new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(value);
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("es-MX", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function differenceLabel(value: number) {
  if (value === 0) return "Sin diferencia";
  return value > 0 ? `Sobrante ${currency(value)}` : `Faltante ${currency(Math.abs(value))}`;
}

function differenceStyle(value: number) {
  if (value === 0) return "border-emerald-200 bg-emerald-50 text-emerald-800";
  return value > 0
    ? "border-sky-200 bg-sky-50 text-sky-800"
    : "border-rose-200 bg-rose-50 text-rose-800";
}

export default function CashCutsPage() {
  const [data, setData] = useState<CashRegisterData>({ activo: null, historial: [] });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [openingAmount, setOpeningAmount] = useState("0");
  const [cashCounted, setCashCounted] = useState("");
  const [movementType, setMovementType] = useState<"entrada" | "retiro">("retiro");
  const [movementAmount, setMovementAmount] = useState("");
  const [movementDetail, setMovementDetail] = useState("");
  const [printableCut, setPrintableCut] = useState<ClosedCashCut | null>(null);
  const { confirm, notify } = useAppAlerts();

  const loadData = useCallback(async () => {
    try {
      setData(await getCashRegisterDataAction());
    } catch (loadError: unknown) {
      setError(loadError instanceof Error ? loadError.message : "No se pudo consultar la caja.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    getCashRegisterDataAction()
      .then((result) => {
        if (active) setData(result);
      })
      .catch((loadError: unknown) => {
        if (active) {
          setError(loadError instanceof Error ? loadError.message : "No se pudo consultar la caja.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleOpen(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      await openCashCutAction({ monto_inicial: Number(openingAmount) });
      notify({
        kind: "success",
        title: "Caja abierta",
        message: "Las ventas nuevas quedarán ligadas a este corte.",
      });
      setCashCounted("");
      await loadData();
    } catch (openError: unknown) {
      setError(openError instanceof Error ? openError.message : "No se pudo abrir la caja.");
    } finally {
      setSaving(false);
    }
  }

  async function handleMovement(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!data.activo) return;
    setSaving(true);
    setError("");
    try {
      await addCashMovementAction({
        corte_id: data.activo.id,
        tipo: movementType,
        monto: Number(movementAmount),
        detalle: movementDetail,
      });
      notify({
        kind: "success",
        title: movementType === "entrada" ? "Entrada registrada" : "Retiro registrado",
        message: "El movimiento quedó asociado al corte abierto.",
      });
      setMovementAmount("");
      setMovementDetail("");
      await loadData();
    } catch (movementError: unknown) {
      setError(movementError instanceof Error ? movementError.message : "No se pudo registrar el movimiento.");
    } finally {
      setSaving(false);
    }
  }

  async function handleClose(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!data.activo) return;
    const confirmed = await confirm({
      title: `Cerrar corte #${data.activo.folio}`,
      message: "Después del cierre no se podrán agregar ventas ni movimientos a este corte.",
      confirmLabel: "Cerrar e imprimir",
      tone: "danger",
    });
    if (!confirmed) return;
    setSaving(true);
    setError("");
    try {
      const closedCut = await closeCashCutAction({
        corte_id: data.activo.id,
        efectivo_contado: Number(cashCounted),
      });
      setPrintableCut(closedCut);
      notify({
        kind: "success",
        title: `Corte #${closedCut.folio} cerrado`,
        message: differenceLabel(closedCut.diferencia),
      });
      setCashCounted("");
      await loadData();
      window.setTimeout(() => window.print(), 300);
    } catch (closeError: unknown) {
      setError(closeError instanceof Error ? closeError.message : "No se pudo cerrar el corte.");
    } finally {
      setSaving(false);
    }
  }

  function printCut(cut: ClosedCashCut) {
    setPrintableCut(cut);
    window.setTimeout(() => window.print(), 100);
  }

  const activeCut = data.activo;

  return (
    <main className="min-h-screen bg-[#f4f6fa] px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-6">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-sky-800">Operación · Efectivo</p>
            <h1 className="mt-2 text-3xl font-black tracking-tight text-slate-950 sm:text-4xl">Cortes de caja</h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">
              Abre el turno, registra entradas o retiros y compara el efectivo contado con el esperado.
            </p>
          </div>
          <Link href="/ventas" className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-slate-950 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-sky-950">
            Ir a ventas <span aria-hidden="true">→</span>
          </Link>
        </header>

        {error ? <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</p> : null}

        {loading ? (
          <section className="rounded-3xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 shadow-sm">
            Consultando el estado de la caja...
          </section>
        ) : activeCut ? (
          <>
            <section className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-slate-950 via-slate-900 to-sky-950 p-5 text-white shadow-xl shadow-slate-900/10 sm:p-8">
              <div aria-hidden="true" className="absolute -right-16 -top-32 h-80 w-80 rounded-full border border-white/10" />
              <div className="relative flex flex-wrap items-start justify-between gap-5">
                <div>
                  <span className="inline-flex items-center gap-2 rounded-full border border-emerald-400/20 bg-emerald-400/10 px-3 py-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-emerald-300">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> Caja abierta
                  </span>
                  <h2 className="mt-4 text-2xl font-black tracking-tight sm:text-3xl">Corte #{activeCut.folio}</h2>
                  <p className="mt-1 text-sm text-slate-300">Abrió {activeCut.abierto_por} · {formatDate(activeCut.abierto_en)}</p>
                </div>
                <div className="rounded-2xl border border-white/10 bg-white/5 px-5 py-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Efectivo esperado</p>
                  <p className="mt-1 text-3xl font-black tracking-tight text-white">{currency(activeCut.efectivo_esperado)}</p>
                </div>
              </div>
              <div className="relative mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
                {[
                  ["Fondo inicial", activeCut.monto_inicial],
                  ["Ventas efectivo", activeCut.ventas_efectivo],
                  ["Ventas tarjeta", activeCut.ventas_tarjeta],
                  ["Transferencias", activeCut.ventas_transferencia],
                  ["Entradas", activeCut.entradas],
                  ["Retiros", activeCut.retiros],
                ].map(([label, amount]) => (
                  <div key={label} className="rounded-xl border border-white/10 bg-white/5 p-3">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{label}</p>
                    <p className="mt-1 text-sm font-bold text-white">{currency(Number(amount))}</p>
                  </div>
                ))}
              </div>
              <p className="relative mt-4 text-xs text-slate-400">{activeCut.numero_ventas} ventas asociadas a este turno.</p>
            </section>

            <section className="grid items-start gap-4 lg:grid-cols-2">
              <form onSubmit={handleMovement} className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6">
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-sky-800">Control de efectivo</p>
                <h2 className="mt-1 text-xl font-bold text-slate-950">Registrar movimiento</h2>
                <p className="mt-1 text-sm text-slate-500">Las entradas aumentan el efectivo esperado; los retiros lo disminuyen.</p>
                <div className="mt-5 grid gap-4 sm:grid-cols-2">
                  <label className="text-sm font-semibold text-slate-700">
                    Tipo
                    <select value={movementType} onChange={(event) => setMovementType(event.target.value as "entrada" | "retiro")} disabled={saving} className={fieldClass}>
                      <option value="retiro">Retiro de efectivo</option>
                      <option value="entrada">Entrada de efectivo</option>
                    </select>
                  </label>
                  <label className="text-sm font-semibold text-slate-700">
                    Importe
                    <input type="number" min="0.01" step="0.01" required value={movementAmount} onChange={(event) => setMovementAmount(event.target.value)} disabled={saving} className={fieldClass} placeholder="$0.00" />
                  </label>
                  <label className="text-sm font-semibold text-slate-700 sm:col-span-2">
                    Motivo
                    <input type="text" maxLength={250} required value={movementDetail} onChange={(event) => setMovementDetail(event.target.value)} disabled={saving} className={fieldClass} placeholder="Ej. compra de cambio, pago de mensajería" />
                  </label>
                </div>
                <button type="submit" disabled={saving} className="mt-5 min-h-11 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50">
                  {saving ? "Guardando..." : "Guardar movimiento"}
                </button>
              </form>

              <form onSubmit={handleClose} className="rounded-3xl border border-amber-200 bg-amber-50/70 p-5 shadow-sm sm:p-6">
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-amber-900">Final del turno</p>
                <h2 className="mt-1 text-xl font-bold text-slate-950">Cerrar y contar caja</h2>
                <p className="mt-1 text-sm leading-5 text-slate-600">Cuenta únicamente el efectivo físico. Tarjetas y transferencias se muestran por separado.</p>
                <div className="mt-5 rounded-2xl border border-amber-200 bg-white px-4 py-3">
                  <div className="flex justify-between gap-3 text-sm text-slate-600"><span>Efectivo esperado</span><strong className="text-slate-950">{currency(activeCut.efectivo_esperado)}</strong></div>
                  <div className="mt-2 flex justify-between gap-3 text-xs text-slate-500"><span>Ventas no efectivo</span><span>{currency(activeCut.ventas_tarjeta + activeCut.ventas_transferencia)}</span></div>
                </div>
                <label className="mt-4 block text-sm font-semibold text-slate-700">
                  Efectivo contado
                  <input type="number" min="0" step="0.01" required value={cashCounted} onChange={(event) => setCashCounted(event.target.value)} disabled={saving} className={fieldClass} placeholder="Cuenta el efectivo de la caja" />
                </label>
                <button type="submit" disabled={saving} className="mt-5 min-h-11 rounded-xl bg-amber-400 px-5 py-2.5 text-sm font-black text-slate-950 shadow-sm transition hover:bg-amber-300 disabled:opacity-50">
                  {saving ? "Cerrando..." : "Cerrar corte e imprimir"}
                </button>
              </form>
            </section>
          </>
        ) : (
          <section className="grid gap-6 overflow-hidden rounded-[2rem] border border-slate-200/80 bg-white shadow-sm md:grid-cols-[1fr_0.85fr]">
            <div className="p-6 sm:p-9">
              <span className="inline-flex items-center gap-2 rounded-full border border-amber-200 bg-amber-50 px-3 py-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-amber-900">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-500" /> Caja cerrada
              </span>
              <h2 className="mt-4 text-2xl font-black tracking-tight text-slate-950 sm:text-3xl">Abre la caja para empezar a vender</h2>
              <p className="mt-2 max-w-lg text-sm leading-6 text-slate-500">
                Registra el efectivo con el que inicia el turno. Todas las ventas quedarán ligadas a este corte hasta que se cierre.
              </p>
              <form onSubmit={handleOpen} className="mt-6 max-w-md">
                <label className="block text-sm font-semibold text-slate-700">
                  Fondo inicial en efectivo
                  <input type="number" min="0" step="0.01" required value={openingAmount} onChange={(event) => setOpeningAmount(event.target.value)} disabled={saving} className={fieldClass} />
                </label>
                <button type="submit" disabled={saving} className="mt-4 min-h-12 rounded-xl bg-amber-400 px-6 py-3 text-sm font-black text-slate-950 shadow-sm transition hover:bg-amber-300 disabled:opacity-50">
                  {saving ? "Abriendo caja..." : "Abrir caja"}
                </button>
              </form>
            </div>
            <div className="flex flex-col justify-center bg-slate-950 p-6 text-white sm:p-9">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-amber-300">Antes de empezar</p>
              <ul className="mt-5 space-y-4 text-sm text-slate-300">
                <li className="flex gap-3"><span className="font-black text-amber-300">01</span><span>Cuenta el fondo inicial y regístralo al abrir.</span></li>
                <li className="flex gap-3"><span className="font-black text-amber-300">02</span><span>Registra cada entrada o retiro con su motivo.</span></li>
                <li className="flex gap-3"><span className="font-black text-amber-300">03</span><span>Al cierre, compara el efectivo contado con el esperado.</span></li>
              </ul>
            </div>
          </section>
        )}

        <section className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-sm">
          <div className="border-b border-slate-100 px-5 py-4 sm:px-6">
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-500">Auditoría</p>
            <h2 className="mt-1 text-lg font-bold text-slate-950">Cortes cerrados</h2>
          </div>
          {data.historial.length === 0 ? (
            <p className="px-5 py-8 text-center text-sm text-slate-500">Los cortes cerrados aparecerán aquí.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[850px] text-left text-sm">
                <thead className="bg-slate-50 text-[10px] uppercase tracking-[0.14em] text-slate-500">
                  <tr>
                    <th className="px-5 py-3 font-bold">Corte</th>
                    <th className="px-5 py-3 font-bold">Horario</th>
                    <th className="px-5 py-3 font-bold">Efectivo esperado</th>
                    <th className="px-5 py-3 font-bold">Contado</th>
                    <th className="px-5 py-3 font-bold">Diferencia</th>
                    <th className="px-5 py-3 text-right font-bold">Reporte</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.historial.map((cut) => (
                    <tr key={cut.id} className="transition hover:bg-sky-50/30">
                      <td className="px-5 py-4">
                        <p className="font-bold text-slate-950">#{cut.folio}</p>
                        <p className="mt-1 text-xs text-slate-500">{cut.numero_ventas} ventas</p>
                      </td>
                      <td className="px-5 py-4 text-xs text-slate-600">
                        <p>{formatDate(cut.abierto_en)}</p>
                        <p className="mt-1">Cerró {cut.cerrado_por}</p>
                      </td>
                      <td className="px-5 py-4 font-semibold text-slate-700">{currency(cut.efectivo_esperado)}</td>
                      <td className="px-5 py-4 font-semibold text-slate-700">{currency(cut.efectivo_contado)}</td>
                      <td className="px-5 py-4">
                        <span className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-bold ${differenceStyle(cut.diferencia)}`}>{differenceLabel(cut.diferencia)}</span>
                      </td>
                      <td className="px-5 py-4 text-right">
                        <button type="button" onClick={() => printCut(cut)} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-50">Imprimir</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {printableCut ? (
        <div className="cash-cut-print-root" aria-hidden="true">
          <article className="cash-cut-print">
            <header>
              <h1>MOTO REPUESTOS</h1>
              <p>REPORTE DE CORTE DE CAJA</p>
            </header>
            <hr />
            <p><strong>Corte:</strong> #{printableCut.folio}</p>
            <p><strong>Abrió:</strong> {printableCut.abierto_por} · {formatDate(printableCut.abierto_en)}</p>
            <p><strong>Cerró:</strong> {printableCut.cerrado_por} · {formatDate(printableCut.cerrado_en)}</p>
            <p><strong>Ventas:</strong> {printableCut.numero_ventas}</p>
            <hr />
            <p><span>Fondo inicial</span><strong>{currency(printableCut.monto_inicial)}</strong></p>
            <p><span>Ventas en efectivo</span><strong>{currency(printableCut.ventas_efectivo)}</strong></p>
            <p><span>Entradas</span><strong>{currency(printableCut.entradas)}</strong></p>
            <p><span>Retiros</span><strong>-{currency(printableCut.retiros)}</strong></p>
            <p className="cash-cut-print-total"><span>Efectivo esperado</span><strong>{currency(printableCut.efectivo_esperado)}</strong></p>
            <p className="cash-cut-print-total"><span>Efectivo contado</span><strong>{currency(printableCut.efectivo_contado)}</strong></p>
            <p className="cash-cut-print-total"><span>{differenceLabel(printableCut.diferencia)}</span><strong>{currency(printableCut.diferencia)}</strong></p>
            <hr />
            <p><span>Ventas con tarjeta</span><strong>{currency(printableCut.ventas_tarjeta)}</strong></p>
            <p><span>Ventas por transferencia</span><strong>{currency(printableCut.ventas_transferencia)}</strong></p>
          </article>
        </div>
      ) : null}
    </main>
  );
}
