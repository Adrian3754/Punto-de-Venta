"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { clearEmployeeSession, getEmployeeSession, saveEmployeeSession } from "@/lib/employeeSession";
import { validateEmpleadoLoginAction } from "@/components/actions/auth.actions";

export default function LoginPage() {
  const router = useRouter();
  const [codigo, setCodigo] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const current = getEmployeeSession();
    if (!current) return;

    let active = true;
    validateEmpleadoLoginAction(current.numero_empleado)
      .then(() => {
        if (active) {
          router.replace(Number(current.nivel_jerarquia) === 4 ? "/dashboard" : "/ventas");
        }
      })
      .catch((err: unknown) => {
        clearEmployeeSession();
        if (active) {
          setError(err instanceof Error ? err.message : "No se pudo validar la sesión.");
        }
      });

    return () => {
      active = false;
    };
  }, [router]);

  async function handleLogin() {
    const empleadoCode = codigo.trim();

    if (!empleadoCode) {
      setError("Ingresa el código de empleado del gafete.");
      return;
    }

    try {
      setLoading(true);
      setError("");

      const perfil = await validateEmpleadoLoginAction(empleadoCode);
      saveEmployeeSession({
        numero_empleado: perfil.numero_empleado ?? empleadoCode,
        nombre: perfil.nombre ?? perfil.numero_empleado ?? empleadoCode,
        rol: perfil.rol ?? undefined,
        nivel_jerarquia: perfil.nivel_jerarquia ?? undefined,
        loggedAt: new Date().toISOString(),
      });
      router.push(Number(perfil.nivel_jerarquia) === 4 ? "/dashboard" : "/ventas");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "No se pudo iniciar sesión.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-slate-950 px-4 py-8">
      <div aria-hidden="true" className="pointer-events-none absolute -left-32 -top-40 h-96 w-96 rounded-full bg-sky-500/15 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-40 -right-32 h-[28rem] w-[28rem] rounded-full bg-amber-400/10 blur-3xl" />
      <div className="relative grid w-full max-w-5xl overflow-hidden rounded-[2rem] border border-white/10 bg-white shadow-2xl shadow-black/30 md:grid-cols-[1fr_0.9fr]">
        <section className="relative hidden flex-col justify-between overflow-hidden bg-gradient-to-br from-slate-900 via-slate-950 to-sky-950 p-10 text-white md:flex lg:p-14">
          <div aria-hidden="true" className="absolute -bottom-28 -right-28 h-80 w-80 rounded-full border border-amber-300/15" />
          <div className="relative flex items-center gap-3">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-400 text-sm font-black text-slate-950">MR</span>
            <div>
              <p className="font-bold">Moto Repuestos</p>
              <p className="text-xs text-slate-400">Punto de venta</p>
            </div>
          </div>
          <div className="relative py-12">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-amber-300">Bienvenido de vuelta</p>
            <h1 className="mt-4 text-4xl font-black leading-tight tracking-tight lg:text-5xl">Tu negocio,<br />en movimiento.</h1>
            <p className="mt-5 max-w-sm text-sm leading-6 text-slate-300">Accede a caja, inventario y ventas con tu código de empleado.</p>
          </div>
          <p className="relative text-xs text-slate-500">Acceso para personal autorizado</p>
        </section>
        <section className="p-6 sm:p-10 lg:p-14">
          <div className="mb-9 flex items-center gap-3 md:hidden">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-400 text-sm font-black text-slate-950">MR</span>
            <div>
              <p className="font-bold text-slate-900">Moto Repuestos</p>
              <p className="text-xs text-slate-500">Punto de venta</p>
            </div>
          </div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-sky-700">Acceso de empleados</p>
          <h2 className="mt-2 text-3xl font-black tracking-tight text-slate-950">Iniciar sesión</h2>
          <p className="mt-2 text-sm leading-6 text-slate-500">Escanea o escribe el código de tu gafete para continuar.</p>

          <div className="mt-8 space-y-5">
            <label className="block">
              <span className="text-sm font-semibold text-slate-700">Código de empleado</span>
              <input
                type="text"
                value={codigo}
                onChange={(event) => setCodigo(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") handleLogin();
                }}
                placeholder="Ej. EMP-001"
                autoComplete="username"
                className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-sky-600 focus:bg-white focus:ring-4 focus:ring-sky-600/10"
              />
            </label>

            {error ? (
              <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>
            ) : null}

            <button
              type="button"
              onClick={handleLogin}
              disabled={loading}
              className="w-full rounded-xl bg-slate-950 px-5 py-3.5 text-sm font-bold text-white shadow-lg shadow-slate-900/15 transition hover:-translate-y-0.5 hover:bg-sky-950 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? "Validando acceso..." : "Entrar al sistema"}
            </button>
          </div>

          <div className="mt-7 flex gap-3 rounded-xl border border-sky-100 bg-sky-50/70 p-4">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-sky-800 shadow-sm" aria-hidden="true">i</span>
            <p className="text-xs leading-5 text-slate-600">El acceso y los permisos de cada empleado se administran desde Usuarios y permisos.</p>
          </div>
        </section>
      </div>
    </main>
  );
}
