"use client";

import Image from "next/image";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ChangeEvent, type FormEvent } from "react";
import BarcodeSvg from "@/components/BarcodeSvg";
import {
  adjustPosStockAction,
  createPosProductAction,
  deletePosProductImageAction,
  getPosProductsAction,
  uploadPosProductImageAction,
  updatePosProductAction,
  type PosProduct,
} from "@/components/actions/pos.actions";
import { useAppAlerts } from "@/components/AppAlerts";
import { getEmployeeSession } from "@/lib/employeeSession";

type ProductForm = {
  nombre: string;
  categoria: string;
  marca: string;
  sku: string;
  codigo_barras: string;
  costo: string;
  precio: string;
  stock_inicial: string;
  stock_minimo: string;
  activo: boolean;
  imagen_url: string;
};

const emptyForm: ProductForm = {
  nombre: "",
  categoria: "",
  marca: "",
  sku: "",
  codigo_barras: "",
  costo: "0",
  precio: "",
  stock_inicial: "0",
  stock_minimo: "0",
  activo: true,
  imagen_url: "",
};

const inputClass =
  "mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-sky-600 focus:ring-4 focus:ring-sky-600/10";

function subscribeToEmployeeSession(onChange: () => void) {
  window.addEventListener("employeeSessionChanged", onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener("employeeSessionChanged", onChange);
    window.removeEventListener("storage", onChange);
  };
}

function isManagerSession() {
  return Number(getEmployeeSession()?.nivel_jerarquia ?? 99) <= 2;
}

function currency(value: number | null) {
  if (value === null) return "—";
  return new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(value);
}

function numberValue(value: string, label: string) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) throw new Error(`${label} no es válido.`);
  return parsed;
}

export default function ProductsPage() {
  const [products, setProducts] = useState<PosProduct[]>([]);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [form, setForm] = useState<ProductForm>(emptyForm);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState("");
  const [editing, setEditing] = useState<PosProduct | null>(null);
  const [stockProduct, setStockProduct] = useState<PosProduct | null>(null);
  const [stockValue, setStockValue] = useState("");
  const [stockReason, setStockReason] = useState("");
  const isManager = useSyncExternalStore(subscribeToEmployeeSession, isManagerSession, () => false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const { notify } = useAppAlerts();

  useEffect(() => {
    if (!imagePreview.startsWith("blob:")) return;
    return () => URL.revokeObjectURL(imagePreview);
  }, [imagePreview]);

  const loadProducts = useCallback(async (term = "", pageNumber = 1) => {
    setLoading(true);
    setError("");
    try {
      const data = await getPosProductsAction({
        search: term,
        includeInactive: isManager,
        page: pageNumber,
      });
      setProducts(data);
    } catch (loadError: unknown) {
      setError(loadError instanceof Error ? loadError.message : "No se pudo cargar el inventario.");
    } finally {
      setLoading(false);
    }
  }, [isManager]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadProducts(search, page);
    }, search ? 180 : 0);
    return () => window.clearTimeout(timer);
  }, [loadProducts, page, search]);

  const visibleProducts = useMemo(
    () => search ? products : products.slice(0, 50),
    [products, search]
  );
  const activeProducts = useMemo(() => visibleProducts.filter((product) => product.activo), [visibleProducts]);
  const lowStockCount = useMemo(
    () => activeProducts.filter((product) => product.stock_actual <= product.stock_minimo).length,
    [activeProducts]
  );
  const inventoryCost = useMemo(
    () => activeProducts.reduce((total, product) => total + (product.costo ?? 0) * product.stock_actual, 0),
    [activeProducts]
  );

  function startNewProduct() {
    setEditing(null);
    setForm(emptyForm);
    setImageFile(null);
    setImagePreview("");
    if (imageInputRef.current) imageInputRef.current.value = "";
    setError("");
    setDialogOpen(true);
  }

  function startEditProduct(product: PosProduct) {
    setEditing(product);
    setForm({
      nombre: product.nombre,
      categoria: product.categoria ?? "",
      marca: product.marca ?? "",
      sku: product.sku,
      codigo_barras: product.codigo_barras,
      costo: String(product.costo ?? 0),
      precio: String(product.precio),
      stock_inicial: String(product.stock_actual),
      stock_minimo: String(product.stock_minimo),
      activo: product.activo,
      imagen_url: product.imagen_url ?? "",
    });
    setImageFile(null);
    setImagePreview(product.imagen_url ?? "");
    if (imageInputRef.current) imageInputRef.current.value = "";
    setError("");
    setDialogOpen(true);
  }

  function selectProductImage(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setError("Usa una imagen JPG, PNG o WebP.");
      event.target.value = "";
      return;
    }
    if (file.size < 1 || file.size > 2 * 1024 * 1024) {
      setError("La imagen debe pesar más de 0 y no superar 2 MB.");
      event.target.value = "";
      return;
    }
    setError("");
    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
  }

  function clearProductImage() {
    setImageFile(null);
    setImagePreview("");
    setForm((current) => ({ ...current, imagen_url: "" }));
    if (imageInputRef.current) imageInputRef.current.value = "";
  }

  function closeProductDialog() {
    setDialogOpen(false);
    setImageFile(null);
    setImagePreview("");
    if (imageInputRef.current) imageInputRef.current.value = "";
  }

  async function submitProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    let uploadedImageUrl: string | null = null;
    const previousImageUrl = editing?.imagen_url ?? null;
    try {
      const cost = numberValue(form.costo, "El costo");
      const price = numberValue(form.precio, "El precio");
      const minimum = numberValue(form.stock_minimo, "La existencia mínima");
      let imageUrl = form.imagen_url;
      if (imageFile) {
        const imageData = new FormData();
        imageData.set("image", imageFile);
        uploadedImageUrl = await uploadPosProductImageAction(imageData);
        imageUrl = uploadedImageUrl;
      }
      if (editing) {
        await updatePosProductAction({
          id: editing.id,
          nombre: form.nombre,
          categoria: form.categoria,
          marca: form.marca,
          sku: form.sku,
          codigo_barras: form.codigo_barras,
          costo: cost,
          precio: price,
          stock_minimo: minimum,
          activo: form.activo,
          imagen_url: imageUrl,
        });
      } else {
        await createPosProductAction({
          nombre: form.nombre,
          categoria: form.categoria,
          marca: form.marca,
          sku: form.sku,
          codigo_barras: form.codigo_barras,
          costo: cost,
          precio: price,
          stock_inicial: numberValue(form.stock_inicial, "La existencia inicial"),
          stock_minimo: minimum,
          imagen_url: imageUrl,
        });
      }
      let cleanupWarning = "";
      if (previousImageUrl && previousImageUrl !== imageUrl) {
        try {
          await deletePosProductImageAction(previousImageUrl);
        } catch (cleanupError: unknown) {
          console.error("No se pudo limpiar la imagen anterior de la refacción:", cleanupError);
          cleanupWarning = " No se pudo eliminar la foto anterior del almacenamiento.";
        }
      }
      notify({
        kind: cleanupWarning ? "info" : "success",
        title: editing ? "Producto actualizado" : "Producto registrado",
        message: `${editing ? "Los cambios quedaron guardados." : "Se registró con su código de barras."}${cleanupWarning}`,
      });
      setDialogOpen(false);
      setForm(emptyForm);
      setImageFile(null);
      setImagePreview("");
      if (imageInputRef.current) imageInputRef.current.value = "";
      await loadProducts(search, page);
    } catch (submitError: unknown) {
      let cleanupWarning = "";
      if (uploadedImageUrl) {
        try {
          await deletePosProductImageAction(uploadedImageUrl);
        } catch (cleanupError: unknown) {
          console.error("No se pudo limpiar la imagen que no quedó asociada:", cleanupError);
          cleanupWarning = " La imagen quedó en el almacenamiento sin asociarse a un producto.";
        }
      }
      const message = submitError instanceof Error ? submitError.message : "No se pudo guardar el producto.";
      setError(`${message}${cleanupWarning}`);
    } finally {
      setSaving(false);
    }
  }

  async function submitStockAdjustment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!stockProduct) return;
    setSaving(true);
    setError("");
    try {
      await adjustPosStockAction({
        producto_id: stockProduct.id,
        stock_nuevo: numberValue(stockValue, "La existencia"),
        detalle: stockReason,
      });
      setStockProduct(null);
      setStockReason("");
      notify({
        kind: "success",
        title: "Existencia actualizada",
        message: `Se actualizó el inventario de ${stockProduct.nombre}.`,
      });
      await loadProducts(search, page);
    } catch (stockError: unknown) {
      setError(stockError instanceof Error ? stockError.message : "No se pudo ajustar la existencia.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#f4f6fa] px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-6">
        <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-sky-800">Almacén · Catálogo</p>
            <h1 className="mt-2 text-3xl font-black tracking-tight text-slate-950 sm:text-4xl">Productos y existencias</h1>
            <p className="mt-2 max-w-2xl text-sm text-slate-600">
              Busca por nombre, SKU o código de barras. Los cambios de inventario quedan en el historial de movimientos.
            </p>
          </div>
          {isManager ? (
            <button type="button" onClick={startNewProduct} className="min-h-11 rounded-xl bg-amber-400 px-5 py-3 text-sm font-bold text-slate-950 shadow-sm transition hover:-translate-y-0.5 hover:bg-amber-300">
              + Agregar producto
            </button>
          ) : null}
        </header>

        {error ? <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</p> : null}

        <section className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
            <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Productos activos en esta página</p>
            <p className="mt-3 text-3xl font-black tracking-tight text-slate-950">{activeProducts.length}</p>
          </div>
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 shadow-sm">
            <p className="text-xs font-bold uppercase tracking-wide text-amber-800">Existencia baja</p>
            <p className="mt-3 text-3xl font-black tracking-tight text-amber-950">{lowStockCount}</p>
          </div>
          {isManager ? (
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Valor de costo en esta lista</p>
              <p className="mt-3 text-3xl font-black tracking-tight text-slate-950">{currency(inventoryCost)}</p>
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Búsqueda</p>
              <p className="mt-2 text-sm font-medium text-slate-700">Escanea el código o escribe el nombre.</p>
            </div>
          )}
        </section>

        <section className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-sm">
          <div className="border-b border-slate-100 p-4 sm:p-5">
            <label htmlFor="product-search" className="text-xs font-bold uppercase tracking-wide text-slate-600">Buscar en el catálogo</label>
            <input
              id="product-search"
              type="search"
              value={search}
              onChange={(event) => { setPage(1); setSearch(event.target.value); }}
              placeholder="Nombre, SKU o código de barras"
              className={`${inputClass} max-w-xl bg-slate-50 py-3 focus:bg-white`}
            />
          </div>
          {loading ? (
            <p className="p-8 text-center text-sm text-slate-500">Cargando inventario...</p>
          ) : products.length === 0 ? (
            <div className="p-10 text-center">
              <p className="font-semibold text-slate-800">No hay productos para mostrar.</p>
              <p className="mt-1 text-sm text-slate-500">
                {search ? "Prueba con otro código o término." : "Registra una refacción para empezar el inventario."}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] text-left text-sm">
                <thead className="bg-slate-50/80 text-[10px] uppercase tracking-[0.14em] text-slate-500">
                  <tr>
                    <th className="px-5 py-3 font-semibold">Refacción</th>
                    <th className="px-5 py-3 font-semibold">Código de barras</th>
                    <th className="px-5 py-3 font-semibold">Precio</th>
                    {isManager ? <th className="px-5 py-3 font-semibold">Costo</th> : null}
                    <th className="px-5 py-3 font-semibold">Existencia</th>
                    {isManager ? <th className="px-5 py-3 text-right font-semibold">Acciones</th> : null}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visibleProducts.map((product) => (
                    <tr key={product.id} className={`transition ${product.activo ? "hover:bg-sky-50/30" : "bg-slate-50 text-slate-500"}`}>
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          {product.imagen_url ? (
                            <Image src={product.imagen_url} alt={product.nombre} width={56} height={56} unoptimized className="h-14 w-14 rounded-lg border border-slate-200 object-cover" />
                          ) : (
                            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg border border-dashed border-slate-300 text-[10px] text-slate-400">Sin foto</span>
                          )}
                          <span>
                            <span className="block font-semibold text-slate-900">{product.nombre}</span>
                            <span className="mt-1 block text-xs text-slate-500">
                              {product.marca || "Sin marca"} · {product.categoria || "Sin categoría"} · SKU {product.sku}
                              {!product.activo ? " · Inactivo" : ""}
                            </span>
                          </span>
                        </div>
                      </td>
                      <td className="px-5 py-4">
                        <BarcodeSvg value={product.codigo_barras} className="h-9 max-w-40" />
                        <p className="mt-1 font-mono text-xs text-slate-600">{product.codigo_barras}</p>
                      </td>
                      <td className="px-5 py-4 font-semibold text-slate-900">{currency(product.precio)}</td>
                      {isManager ? <td className="px-5 py-4 text-slate-700">{currency(product.costo)}</td> : null}
                      <td className="px-5 py-4">
                        <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-bold ${product.stock_actual <= product.stock_minimo ? "bg-amber-100 text-amber-900" : "bg-emerald-100 text-emerald-900"}`}>
                          {product.stock_actual} en stock
                        </span>
                        <span className="ml-2 text-xs text-slate-500">mín. {product.stock_minimo}</span>
                      </td>
                      {isManager ? (
                        <td className="px-5 py-4">
                          <div className="flex justify-end gap-2">
                            <button type="button" onClick={() => { setStockProduct(product); setStockValue(String(product.stock_actual)); setError(""); }} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100">
                              Ajustar stock
                            </button>
                            <button type="button" onClick={() => startEditProduct(product)} className="rounded-lg border border-sky-200 px-3 py-2 text-xs font-semibold text-sky-800 hover:bg-sky-50">
                              Editar
                            </button>
                          </div>
                        </td>
                      ) : null}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className="border-t border-slate-100 px-5 py-3 text-xs text-slate-500">
            Los lectores USB de código de barras funcionan como teclado. Usa la búsqueda para encontrar productos del catálogo completo.
          </div>
          {!search ? (
            <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3">
              <button
                type="button"
                onClick={() => setPage((current) => Math.max(1, current - 1))}
                disabled={page === 1 || loading}
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 disabled:opacity-40"
              >
                Anterior
              </button>
              <span className="text-sm text-slate-500">Página {page}</span>
              <button
                type="button"
                onClick={() => setPage((current) => current + 1)}
                disabled={products.length <= 50 || loading}
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 disabled:opacity-40"
              >
                Siguiente
              </button>
            </div>
          ) : null}
        </section>
      </div>

      {dialogOpen ? (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/50 p-3 sm:p-6" role="presentation">
          <section role="dialog" aria-modal="true" aria-labelledby="product-dialog-title" className="max-h-[95vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl sm:p-7">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="product-dialog-title" className="text-xl font-bold text-slate-950">{editing ? "Editar refacción" : "Registrar refacción"}</h2>
                <p className="mt-1 text-sm text-slate-500">Los códigos vacíos se generan automáticamente al guardar.</p>
              </div>
              <button type="button" onClick={closeProductDialog} aria-label="Cerrar" className="rounded-lg px-3 py-2 text-slate-500 hover:bg-slate-100">✕</button>
            </div>
            <form onSubmit={submitProduct} className="mt-5 grid gap-4 sm:grid-cols-2">
              <label className="text-sm font-medium text-slate-700 sm:col-span-2">Nombre de la refacción
                <input required maxLength={160} value={form.nombre} onChange={(event) => setForm({ ...form, nombre: event.target.value })} className={inputClass} placeholder="Ej. Balatas delanteras" />
              </label>
              <label className="text-sm font-medium text-slate-700">Categoría
                <input value={form.categoria} maxLength={80} onChange={(event) => setForm({ ...form, categoria: event.target.value })} className={inputClass} placeholder="Frenos, motor, eléctrico..." />
              </label>
              <label className="text-sm font-medium text-slate-700">Marca
                <input value={form.marca} maxLength={80} onChange={(event) => setForm({ ...form, marca: event.target.value })} className={inputClass} placeholder="Marca de la pieza" />
              </label>
              <div className="sm:col-span-2">
                <label htmlFor="product-image" className="text-sm font-medium text-slate-700">Foto de la refacción
                  <input
                    ref={imageInputRef}
                    id="product-image"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    disabled={saving}
                    onChange={selectProductImage}
                    className={inputClass}
                  />
                </label>
                <p className="mt-1 text-xs text-slate-500">JPG, PNG o WebP; máximo 2 MB.</p>
                {imagePreview ? (
                  <div className="mt-3 flex items-center gap-3">
                    <Image src={imagePreview} alt={`Vista previa de ${form.nombre || "la refacción"}`} width={96} height={96} unoptimized className="h-24 w-24 rounded-xl border border-slate-200 object-cover" />
                    <button type="button" disabled={saving} onClick={clearProductImage} className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">Quitar foto</button>
                  </div>
                ) : <p className="mt-2 text-xs text-slate-500">Sin foto seleccionada.</p>}
              </div>
              <label className="text-sm font-medium text-slate-700">SKU
                <input value={form.sku} maxLength={60} onChange={(event) => setForm({ ...form, sku: event.target.value })} className={inputClass} placeholder="Se genera automáticamente" />
              </label>
              <label className="text-sm font-medium text-slate-700">Código de barras
                <input value={form.codigo_barras} maxLength={80} onChange={(event) => setForm({ ...form, codigo_barras: event.target.value })} className={inputClass} placeholder="Escanea o deja vacío para generarlo" />
              </label>
              <label className="text-sm font-medium text-slate-700">Costo unitario (MXN)
                <input required min="0" step="0.01" type="number" value={form.costo} onChange={(event) => setForm({ ...form, costo: event.target.value })} className={inputClass} />
              </label>
              <label className="text-sm font-medium text-slate-700">Precio de venta (MXN)
                <input required min="0.01" step="0.01" type="number" value={form.precio} onChange={(event) => setForm({ ...form, precio: event.target.value })} className={inputClass} />
              </label>
              {editing ? (
                <label className="text-sm font-medium text-slate-700">Existencia mínima
                  <input required min="0" step="1" type="number" value={form.stock_minimo} onChange={(event) => setForm({ ...form, stock_minimo: event.target.value })} className={inputClass} />
                </label>
              ) : (
                <>
                  <label className="text-sm font-medium text-slate-700">Existencia inicial
                    <input required min="0" step="1" type="number" value={form.stock_inicial} onChange={(event) => setForm({ ...form, stock_inicial: event.target.value })} className={inputClass} />
                  </label>
                  <label className="text-sm font-medium text-slate-700">Existencia mínima
                    <input required min="0" step="1" type="number" value={form.stock_minimo} onChange={(event) => setForm({ ...form, stock_minimo: event.target.value })} className={inputClass} />
                  </label>
                </>
              )}
              {editing ? (
                <label className="flex items-center gap-2 self-end pb-2 text-sm font-medium text-slate-700">
                  <input type="checkbox" checked={form.activo} onChange={(event) => setForm({ ...form, activo: event.target.checked })} className="h-4 w-4 accent-sky-700" />
                  Producto activo y disponible para venta
                </label>
              ) : null}
              {error ? <p role="alert" className="sm:col-span-2 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800">{error}</p> : null}
              <div className="flex justify-end gap-3 pt-2 sm:col-span-2">
                <button type="button" onClick={closeProductDialog} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700">Cancelar</button>
                <button type="submit" disabled={saving} className="rounded-xl bg-sky-700 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-60">{saving ? "Guardando..." : editing ? "Guardar cambios" : "Registrar producto"}</button>
              </div>
            </form>
          </section>
        </div>
      ) : null}

      {stockProduct ? (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/50 p-3" role="presentation">
          <section role="dialog" aria-modal="true" aria-labelledby="stock-dialog-title" className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <h2 id="stock-dialog-title" className="text-xl font-bold text-slate-950">Ajustar existencia</h2>
            <p className="mt-1 text-sm text-slate-600">{stockProduct.nombre} · actual: {stockProduct.stock_actual}</p>
            <form onSubmit={submitStockAdjustment} className="mt-5 space-y-4">
              <label className="block text-sm font-medium text-slate-700">Nueva existencia
                <input required min="0" step="1" type="number" value={stockValue} onChange={(event) => setStockValue(event.target.value)} className={inputClass} />
              </label>
              <label className="block text-sm font-medium text-slate-700">Motivo del ajuste
                <input value={stockReason} maxLength={300} onChange={(event) => setStockReason(event.target.value)} className={inputClass} placeholder="Conteo físico, recepción, merma..." />
              </label>
              {error ? <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800">{error}</p> : null}
              <div className="flex justify-end gap-3">
                <button type="button" onClick={() => setStockProduct(null)} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700">Cancelar</button>
                <button type="submit" disabled={saving} className="rounded-xl bg-sky-700 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-60">{saving ? "Guardando..." : "Guardar ajuste"}</button>
              </div>
            </form>
          </section>
        </div>
      ) : null}
    </main>
  );
}
