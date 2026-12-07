"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { clearEmployeeSessionAction } from "@/components/actions/auth.actions";
import {
  clearEmployeeSession,
  getEmployeeSession,
  type EmployeeSession,
} from "@/lib/employeeSession";

const navigationItems = [
  { href: "/dashboard", label: "Resumen", icon: "⌂", minLevel: 4 },
  { href: "/ventas", label: "Ventas", icon: "▣", minLevel: 3 },
  { href: "/caja/cortes", label: "Cortes de caja", icon: "$", minLevel: 3 },
  { href: "/productos", label: "Inventario", icon: "⚙", minLevel: 3 },
  { href: "/ventas/historial", label: "Historial de ventas", icon: "▤", minLevel: 2 },
  { href: "/settings/usuarios", label: "Usuarios y permisos", icon: "♙", minLevel: 1 },
] as const;

function isActivePath(pathname: string, href: string) {
  if (href === "/ventas") return pathname === href;
  if (href === "/dashboard") return pathname === href;
  if (href === "/settings") {
    return pathname === href;
  }

  return pathname === href || pathname.startsWith(`${href}/`);
}

export default function WorkspaceNavigation({
  children,
}: {
  children: ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [session, setSession] = useState<EmployeeSession | null>(null);
  const [sessionChecked, setSessionChecked] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [logoutError, setLogoutError] = useState("");

  useEffect(() => {
    const updateSession = () => {
      setSession(getEmployeeSession());
      setSessionChecked(true);
    };

    Promise.resolve().then(updateSession);
    window.addEventListener("employeeSessionChanged", updateSession);
    window.addEventListener("storage", updateSession);

    return () => {
      window.removeEventListener("employeeSessionChanged", updateSession);
      window.removeEventListener("storage", updateSession);
    };
  }, []);

  const isStandalonePage = pathname === "/" || pathname === "/login";
  const isAllowedPosPage =
    pathname === "/dashboard" ||
    pathname === "/ventas" ||
    pathname.startsWith("/ventas/") ||
    pathname.startsWith("/caja/") ||
    pathname === "/productos" ||
    pathname === "/settings/usuarios";
  const isLegacyRoute = !isStandalonePage && !isAllowedPosPage;

  useEffect(() => {
    if (!isStandalonePage && sessionChecked && !session) {
      router.replace("/login");
    }
  }, [isStandalonePage, router, session, sessionChecked]);

  useEffect(() => {
    if (sessionChecked && session && isLegacyRoute) {
      router.replace("/dashboard");
    }
  }, [isLegacyRoute, pathname, router, session, sessionChecked]);

  const userLevel = Number(session?.nivel_jerarquia ?? 3);
  const isLevelFourRouteRestricted =
    userLevel === 4 && pathname !== "/dashboard";

  useEffect(() => {
    if (sessionChecked && session && isLevelFourRouteRestricted) {
      router.replace("/dashboard");
    }
  }, [isLevelFourRouteRestricted, router, session, sessionChecked]);

  if (isStandalonePage && !(sessionChecked && session && userLevel === 4 && pathname === "/")) {
    return children;
  }

  if (!sessionChecked || !session) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-950 px-4">
        <p className="rounded-2xl border border-slate-200 bg-white px-5 py-4 text-sm text-slate-600 shadow-sm">
          {sessionChecked ? "Redirigiendo al inicio de sesión..." : "Verificando sesión..."}
        </p>
      </main>
    );
  }

  if (isLevelFourRouteRestricted) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-950 px-4">
        <p className="rounded-2xl border border-slate-200 bg-white px-5 py-4 text-sm text-slate-600 shadow-sm">
          Redirigiendo al inicio...
        </p>
      </main>
    );
  }

  if (isLegacyRoute) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-950 px-4">
        <p className="rounded-2xl border border-slate-200 bg-white px-5 py-4 text-sm text-slate-600 shadow-sm">
          Abriendo Ventas...
        </p>
      </main>
    );
  }

  const visibleItems = navigationItems.filter(
    (item) => userLevel <= item.minLevel
  );

  const handleLogout = async () => {
    setLogoutError("");
    try {
      await clearEmployeeSessionAction();
      clearEmployeeSession();
      setSession(null);
      setMobileMenuOpen(false);
      router.replace("/login");
    } catch (error: unknown) {
      console.error("No se pudo cerrar la sesión del servidor:", error);
      setLogoutError("No se pudo cerrar la sesión. Revisa tu conexión e inténtalo otra vez.");
    }
  };

  return (
    <div className="min-h-screen bg-[#f4f6fa] lg:flex">
      {mobileMenuOpen && (
        <button
          type="button"
          aria-label="Cerrar menú"
          className="fixed inset-0 z-40 bg-slate-950/65 backdrop-blur-sm lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      <aside
        id="workspace-navigation"
        className={`fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col border-r border-white/5 bg-slate-950 text-white shadow-2xl transition-transform duration-200 lg:sticky lg:top-0 lg:h-screen lg:max-w-none lg:translate-x-0 lg:shadow-none ${
          mobileMenuOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-5">
          <Link
            href="/dashboard"
            className="flex min-w-0 items-center gap-3"
            onClick={() => setMobileMenuOpen(false)}
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-400 text-sm font-black text-slate-950 shadow-lg shadow-amber-950/20">MR</span>
            <span className="min-w-0">
              <span className="block truncate font-bold tracking-tight text-white">
                Moto Repuestos
              </span>
              <span className="block text-xs text-slate-400">Punto de venta</span>
            </span>
          </Link>
          <button
            type="button"
            aria-label="Cerrar menú"
            className="rounded-lg p-2 text-slate-400 hover:bg-white/10 lg:hidden"
            onClick={() => setMobileMenuOpen(false)}
          >
            <span aria-hidden="true">✕</span>
          </button>
        </div>

        <nav
          aria-label="Navegación principal"
          className="flex-1 space-y-1 overflow-y-auto px-3 py-6"
        >
          <p className="px-3 pb-3 text-[10px] font-bold uppercase tracking-[0.2em] text-slate-500">
            Menú principal
          </p>
          {visibleItems.map((item) => {
            const active = isActivePath(pathname, item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                onClick={() => setMobileMenuOpen(false)}
                className={`group flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium transition ${
                  active
                    ? "bg-white/10 text-white ring-1 ring-white/10"
                    : "text-slate-400 hover:bg-white/5 hover:text-white"
                }`}
              >
                <span className={`flex h-8 w-8 items-center justify-center rounded-lg text-base transition ${active ? "bg-amber-400 text-slate-950" : "bg-white/5 text-slate-400 group-hover:text-amber-300"}`} aria-hidden="true">
                  {item.icon}
                </span>
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-white/10 p-4">
          {logoutError ? (
            <p role="alert" className="mb-3 rounded-lg border border-rose-400/20 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
              {logoutError}
            </p>
          ) : null}
          <div className="mb-3 flex items-center gap-3 rounded-2xl border border-white/10 bg-white/5 px-3 py-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-800 text-sm font-bold text-amber-300">
              {(session?.nombre || session?.numero_empleado || "U").slice(0, 1).toLocaleUpperCase("es-MX")}
            </span>
            <span className="min-w-0">
              <p className="truncate text-sm font-semibold text-white">
                {session?.nombre || session?.numero_empleado || "Usuario"}
              </p>
              <p className="mt-0.5 truncate text-xs text-slate-400">
                {session?.rol || "Usuario"}
              </p>
            </span>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-semibold text-slate-400 transition hover:bg-rose-500/10 hover:text-rose-300"
          >
            <span className="w-6 text-center" aria-hidden="true">
              ↪
            </span>
            Cerrar sesión
          </button>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-white/10 bg-slate-950 px-4 py-3 text-white shadow-lg shadow-slate-950/10 lg:hidden">
          <button
            type="button"
            aria-controls="workspace-navigation"
            aria-expanded={mobileMenuOpen}
            aria-label={mobileMenuOpen ? "Cerrar menú" : "Abrir menú"}
            onClick={() => setMobileMenuOpen((open) => !open)}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/15 text-lg text-slate-200 hover:bg-white/10"
          >
            {mobileMenuOpen ? "✕" : "☰"}
          </button>
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-400 text-xs font-black text-slate-950">MR</span>
          <span className="truncate font-semibold text-white">
            {navigationItems.find((item) => isActivePath(pathname, item.href))
              ?.label || "Moto Repuestos"}
          </span>
        </header>
        <header className="sticky top-0 z-30 hidden h-[68px] items-center justify-between border-b border-slate-200/80 bg-white/85 px-8 backdrop-blur-xl lg:flex">
          <div className="flex items-center gap-3">
            <span className="h-2 w-2 rounded-full bg-emerald-500 shadow-[0_0_0_4px_rgba(16,185,129,0.12)]" />
            <span className="text-sm font-semibold text-slate-800">
              {navigationItems.find((item) => isActivePath(pathname, item.href))?.label || "Moto Repuestos"}
            </span>
            <span className="text-slate-300">/</span>
            <span className="text-sm text-slate-500">Punto de venta</span>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs font-medium text-slate-500">Sesión activa</span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-xs font-bold text-amber-300">
              {(session?.nombre || session?.numero_empleado || "U").slice(0, 1).toLocaleUpperCase("es-MX")}
            </span>
            <span className="max-w-44 truncate text-sm font-semibold text-slate-800">{session?.nombre || session?.numero_empleado}</span>
          </div>
        </header>
        {children}
      </div>
    </div>
  );
}
