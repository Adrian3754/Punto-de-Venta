"use server";

import { revalidatePath } from "next/cache";
import { createServerSupabaseClient } from "@/lib/supabase";
import { getServerEmployeeSession } from "@/lib/serverEmployeeSession";

const PRODUCT_IMAGE_BUCKET = "refacciones-productos";
const MAX_PRODUCT_IMAGE_SIZE = 2 * 1024 * 1024;
const PRODUCT_IMAGE_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

export type PosProduct = {
  id: string;
  sku: string;
  codigo_barras: string;
  nombre: string;
  marca: string | null;
  categoria_id: string | null;
  categoria: string | null;
  costo: number | null;
  precio: number;
  stock_actual: number;
  stock_minimo: number;
  activo: boolean;
  imagen_url: string | null;
};

export type PosSale = {
  id: string;
  folio: number;
  cliente: string | null;
  metodo_pago: "efectivo" | "tarjeta" | "transferencia";
  subtotal: number;
  total: number;
  recibido: number;
  cambio: number;
  vendido_por: string;
  created_at: string;
};

export type PosSaleLine = {
  id: string;
  venta_id: string;
  sku: string;
  codigo_barras: string;
  nombre_producto: string;
  cantidad: number;
  precio_unitario: number;
  total_linea: number;
};

export type PosSaleWithLines = PosSale & { detalles: PosSaleLine[] };

export type PosOverview = {
  productos_activos: number;
  stock_bajo: number;
  unidades_en_stock: number;
  ventas_hoy: number;
  total_ventas_hoy: number;
};

export type CashCutSummary = {
  id: string;
  folio: number;
  monto_inicial: number;
  abierto_por: string;
  abierto_en: string;
  ventas_efectivo: number;
  ventas_tarjeta: number;
  ventas_transferencia: number;
  entradas: number;
  retiros: number;
  efectivo_esperado: number;
  numero_ventas: number;
};

export type ClosedCashCut = CashCutSummary & {
  estado: "cerrado";
  cerrado_por: string;
  cerrado_en: string;
  efectivo_contado: number;
  diferencia: number;
};

export type CashRegisterData = {
  activo: CashCutSummary | null;
  historial: ClosedCashCut[];
};

type PosActor = {
  numero_empleado: string;
  nombre: string;
  nivel_jerarquia: number;
};

function requireValue(value: unknown, label: string, maxLength: number) {
  if (typeof value !== "string") {
    throw new Error(`${label} no es válido.`);
  }
  const normalized = value.trim();
  if (!normalized || normalized.length > maxLength) {
    throw new Error(`${label} es obligatorio y debe tener máximo ${maxLength} caracteres.`);
  }
  return normalized;
}

function optionalText(value: unknown, maxLength: number, label: string) {
  if (typeof value !== "string") {
    throw new Error(`${label} no es válido.`);
  }
  return value.trim().slice(0, maxLength);
}

function validateProductImageUrl(value: unknown): string | null {
  if (typeof value !== "string") {
    throw new Error("La imagen del producto no es válida.");
  }
  const imageUrl = value.trim();
  if (!imageUrl) return null;
  if (imageUrl.length > 2048) {
    throw new Error("La dirección de la imagen es demasiado larga.");
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!supabaseUrl) {
    throw new Error("Falta configurar la dirección de Supabase en el servidor.");
  }
  let url: URL;
  let configuredUrl: URL;
  try {
    url = new URL(imageUrl);
    configuredUrl = new URL(supabaseUrl);
  } catch {
    throw new Error("La imagen debe estar en el almacenamiento de este proyecto.");
  }
  const expectedPath = `/storage/v1/object/public/${PRODUCT_IMAGE_BUCKET}/`;
  if (
    url.origin !== configuredUrl.origin ||
    !url.pathname.startsWith(expectedPath) ||
    url.search ||
    url.hash
  ) {
    throw new Error("La imagen debe estar en el almacenamiento de este proyecto.");
  }
  return imageUrl;
}

function getProductImageStoragePath(imageUrl: string) {
  const validatedUrl = validateProductImageUrl(imageUrl);
  if (!validatedUrl) throw new Error("La imagen del producto no es válida.");
  const path = new URL(validatedUrl).pathname.slice(
    `/storage/v1/object/public/${PRODUCT_IMAGE_BUCKET}/`.length
  );
  try {
    return decodeURIComponent(path);
  } catch {
    throw new Error("La dirección de la imagen no es válida.");
  }
}

async function requirePosActor(maxLevel = 3): Promise<PosActor> {
  const session = await getServerEmployeeSession();
  if (!session) {
    throw new Error("Tu sesión venció o no es válida. Inicia sesión de nuevo.");
  }

  const supabase = createServerSupabaseClient();
  const { data, error } = await supabase
    .from("perfiles")
    .select("numero_empleado, nombre, nivel_jerarquia")
    .eq("numero_empleado", session.numero_empleado)
    .maybeSingle();

  if (error) {
    console.error("Error validando el empleado del punto de venta:", error.message);
    throw new Error("No se pudo validar el empleado en la base de datos.");
  }
  if (!data?.numero_empleado) {
    throw new Error("La sesión no corresponde a un empleado registrado.");
  }

  const actor = {
    numero_empleado: String(data.numero_empleado),
    nombre: String(data.nombre || data.numero_empleado),
    nivel_jerarquia: Number(data.nivel_jerarquia ?? 3),
  };
  if (!Number.isInteger(actor.nivel_jerarquia) || actor.nivel_jerarquia > maxLevel) {
    throw new Error("No tienes permiso para realizar esta operación.");
  }
  return actor;
}

function explainPosDatabaseError(message: string) {
  if (
    message.includes("cortes_caja") ||
    message.includes("movimientos_caja") ||
    message.includes("registrar_venta_refacciones_con_corte") ||
    message.includes("abrir_corte_caja") ||
    message.includes("cerrar_corte_caja") ||
    message.includes("registrar_movimiento_caja")
  ) {
    return `Falta instalar el módulo de cortes de caja. Aplica la migración supabase/migrations/20261114130000_cortes_caja.sql. Detalle: ${message}`;
  }
  if (
    message.includes("imagen_url") ||
    message.includes("crear_producto_refaccion_con_imagen") ||
    message.includes("actualizar_producto_refaccion_con_imagen")
  ) {
    return `Falta instalar el soporte de imágenes. Aplica la migración supabase/migrations/20261114110000_refacciones_product_images.sql. Detalle: ${message}`;
  }
  if (
    message.includes("productos_refacciones") ||
    message.includes("categorias_refacciones") ||
    message.includes("ventas_refacciones") ||
    message.includes("crear_producto_refaccion") ||
    message.includes("actualizar_producto_refaccion") ||
    message.includes("ajustar_stock_refaccion") ||
    message.includes("registrar_venta_refacciones") ||
    message.includes("resumen_pos_refacciones")
  ) {
    return `Falta instalar el módulo de punto de venta. Aplica la migración supabase/migrations/20261114090000_moto_parts_pos.sql. Detalle: ${message}`;
  }
  return message;
}

async function getActiveCashCutSummary(): Promise<CashCutSummary | null> {
  const supabase = createServerSupabaseClient();
  const { data: cut, error: cutError } = await supabase
    .from("cortes_caja")
    .select("id, folio, monto_inicial, abierto_por, abierto_en")
    .eq("estado", "abierto")
    .maybeSingle();
  if (cutError) throw new Error(explainPosDatabaseError(cutError.message));
  if (!cut) return null;

  const { data, error } = await supabase.rpc("resumen_corte_caja", {
    p_corte_id: cut.id,
  });
  if (error) throw new Error(explainPosDatabaseError(error.message));
  const summary = Array.isArray(data) ? data[0] : data;
  if (!summary) {
    throw new Error("No se pudo calcular el resumen de la caja abierta.");
  }

  return {
    id: cut.id,
    folio: Number(cut.folio),
    monto_inicial: Number(cut.monto_inicial),
    abierto_por: cut.abierto_por,
    abierto_en: cut.abierto_en,
    ventas_efectivo: Number(summary.ventas_efectivo),
    ventas_tarjeta: Number(summary.ventas_tarjeta),
    ventas_transferencia: Number(summary.ventas_transferencia),
    entradas: Number(summary.entradas),
    retiros: Number(summary.retiros),
    efectivo_esperado: Number(summary.efectivo_esperado),
    numero_ventas: Number(summary.numero_ventas),
  };
}

export async function getOpenCashCutAction(): Promise<CashCutSummary | null> {
  await requirePosActor(3);
  return getActiveCashCutSummary();
}

export async function getCashRegisterDataAction(): Promise<CashRegisterData> {
  await requirePosActor(3);
  const supabase = createServerSupabaseClient();
  const [activo, { data: closedCuts, error }] = await Promise.all([
    getActiveCashCutSummary(),
    supabase
      .from("cortes_caja")
      .select("id, folio, estado, monto_inicial, ventas_efectivo, ventas_tarjeta, ventas_transferencia, entradas, retiros, efectivo_esperado, efectivo_contado, diferencia, numero_ventas, abierto_por, cerrado_por, abierto_en, cerrado_en")
      .eq("estado", "cerrado")
      .order("cerrado_en", { ascending: false })
      .limit(30),
  ]);
  if (error) throw new Error(explainPosDatabaseError(error.message));

  const historial: ClosedCashCut[] = (closedCuts ?? []).map((cut) => ({
    id: cut.id,
    folio: Number(cut.folio),
    estado: "cerrado",
    monto_inicial: Number(cut.monto_inicial),
    ventas_efectivo: Number(cut.ventas_efectivo),
    ventas_tarjeta: Number(cut.ventas_tarjeta),
    ventas_transferencia: Number(cut.ventas_transferencia),
    entradas: Number(cut.entradas),
    retiros: Number(cut.retiros),
    efectivo_esperado: Number(cut.efectivo_esperado),
    efectivo_contado: Number(cut.efectivo_contado),
    diferencia: Number(cut.diferencia),
    numero_ventas: Number(cut.numero_ventas),
    abierto_por: cut.abierto_por,
    cerrado_por: cut.cerrado_por,
    abierto_en: cut.abierto_en,
    cerrado_en: cut.cerrado_en,
  }));
  return { activo, historial };
}

export async function openCashCutAction(input: { monto_inicial: number }) {
  if (!input || typeof input !== "object" || !Number.isFinite(input.monto_inicial) || input.monto_inicial < 0) {
    throw new Error("El fondo inicial debe ser un importe válido igual o mayor que cero.");
  }
  const actor = await requirePosActor(3);
  const montoInicial = Math.round(input.monto_inicial * 100) / 100;
  const supabase = createServerSupabaseClient();
  const { error } = await supabase.rpc("abrir_corte_caja", {
    p_monto_inicial: montoInicial,
    p_abierto_por: actor.nombre,
  });
  if (error) {
    if (error.message.includes("Ya existe una caja abierta")) {
      throw new Error(error.message);
    }
    throw new Error(explainPosDatabaseError(error.message));
  }
  revalidatePath("/caja/cortes");
  revalidatePath("/ventas");
}

export async function addCashMovementAction(input: {
  corte_id: string;
  tipo: "entrada" | "retiro";
  monto: number;
  detalle: string;
}) {
  if (!input || typeof input !== "object") {
    throw new Error("Los datos del movimiento no son válidos.");
  }
  const actor = await requirePosActor(3);
  const corteId = requireValue(input.corte_id, "El corte", 80);
  if (input.tipo !== "entrada" && input.tipo !== "retiro") {
    throw new Error("Selecciona si es una entrada o un retiro de efectivo.");
  }
  if (!Number.isFinite(input.monto) || input.monto <= 0) {
    throw new Error("El importe debe ser mayor que cero.");
  }
  const monto = Math.round(input.monto * 100) / 100;
  const detalle = requireValue(input.detalle, "El motivo", 250);
  const supabase = createServerSupabaseClient();
  const { error } = await supabase.rpc("registrar_movimiento_caja", {
    p_corte_id: corteId,
    p_tipo: input.tipo,
    p_monto: monto,
    p_detalle: detalle,
    p_registrado_por: actor.nombre,
  });
  if (error) throw new Error(explainPosDatabaseError(error.message));
  revalidatePath("/caja/cortes");
}

export async function closeCashCutAction(input: {
  corte_id: string;
  efectivo_contado: number;
}) {
  if (!input || typeof input !== "object") {
    throw new Error("Los datos del cierre no son válidos.");
  }
  const actor = await requirePosActor(3);
  const corteId = requireValue(input.corte_id, "El corte", 80);
  if (!Number.isFinite(input.efectivo_contado) || input.efectivo_contado < 0) {
    throw new Error("El efectivo contado debe ser un importe válido igual o mayor que cero.");
  }
  const efectivoContado = Math.round(input.efectivo_contado * 100) / 100;
  const supabase = createServerSupabaseClient();
  const { data, error } = await supabase.rpc("cerrar_corte_caja", {
    p_corte_id: corteId,
    p_efectivo_contado: efectivoContado,
    p_cerrado_por: actor.nombre,
  });
  if (error) throw new Error(explainPosDatabaseError(error.message));
  const cut = Array.isArray(data) ? data[0] : data;
  if (!cut?.id || !cut.cerrado_en) {
    throw new Error("La base de datos no confirmó el cierre de caja.");
  }
  revalidatePath("/caja/cortes");
  revalidatePath("/ventas");
  return {
    id: cut.id as string,
    folio: Number(cut.folio),
    estado: "cerrado",
    monto_inicial: Number(cut.monto_inicial),
    ventas_efectivo: Number(cut.ventas_efectivo),
    ventas_tarjeta: Number(cut.ventas_tarjeta),
    ventas_transferencia: Number(cut.ventas_transferencia),
    entradas: Number(cut.entradas),
    retiros: Number(cut.retiros),
    efectivo_esperado: Number(cut.efectivo_esperado),
    efectivo_contado: Number(cut.efectivo_contado),
    diferencia: Number(cut.diferencia),
    numero_ventas: Number(cut.numero_ventas),
    abierto_por: String(cut.abierto_por),
    cerrado_por: String(cut.cerrado_por),
    abierto_en: String(cut.abierto_en),
    cerrado_en: String(cut.cerrado_en),
  } satisfies ClosedCashCut;
}

export async function getPosProductsAction(options: {
  search?: string;
  includeInactive?: boolean;
  page?: number;
} = {}): Promise<PosProduct[]> {
  if (!options || typeof options !== "object") {
    throw new Error("Los filtros del inventario no son válidos.");
  }
  if (
    options.includeInactive !== undefined &&
    typeof options.includeInactive !== "boolean"
  ) {
    throw new Error("El filtro de productos inactivos no es válido.");
  }
  const actor = await requirePosActor(options.includeInactive ? 2 : 3);
  if (options.search !== undefined && typeof options.search !== "string") {
    throw new Error("El texto de búsqueda no es válido.");
  }
  const search = options.search?.trim().slice(0, 100) ?? "";
  const requestedPage = options.page;
  if (
    requestedPage !== undefined &&
    (typeof requestedPage !== "number" ||
      !Number.isSafeInteger(requestedPage) ||
      requestedPage < 1)
  ) {
    throw new Error("La página seleccionada no es válida.");
  }
  const page = requestedPage ?? 1;
  const supabase = createServerSupabaseClient();
  const selectFields =
    "id, sku, codigo_barras, nombre, marca, categoria_id, costo, precio, stock_actual, stock_minimo, activo, imagen_url";
  const buildProductsQuery = () => {
    const query = supabase.from("productos_refacciones").select(selectFields);
    return options.includeInactive ? query : query.eq("activo", true);
  };

  if (!search) {
    const { data, error } = await buildProductsQuery()
      .order("nombre", { ascending: true })
      .range((page - 1) * 50, page * 50);
    if (error) throw new Error(explainPosDatabaseError(error.message));
    const products = data ?? [];
    const { data: categories, error: categoriesError } = await supabase
      .from("categorias_refacciones")
      .select("id, nombre");
    if (categoriesError) throw new Error(explainPosDatabaseError(categoriesError.message));
    const categoryNames = new Map((categories ?? []).map((category) => [category.id, category.nombre]));
    return products.map((product) => ({
      ...product,
      costo: actor.nivel_jerarquia <= 2 ? Number(product.costo) : null,
      precio: Number(product.precio),
      stock_actual: Number(product.stock_actual),
      stock_minimo: Number(product.stock_minimo),
      categoria: product.categoria_id
        ? categoryNames.get(product.categoria_id) ?? null
        : null,
    }));
  }

  const escapedSearch = search.replace(/[\\%_]/g, "\\$&");
  const queries = [
    buildProductsQuery().eq("codigo_barras", search),
    buildProductsQuery().eq("sku", search),
    buildProductsQuery().ilike("nombre", `%${escapedSearch}%`),
  ];
  const results = await Promise.all(queries.map((query) => query.limit(30)));
  const failedResult = results.find((result) => result.error);
  if (failedResult?.error) {
    throw new Error(explainPosDatabaseError(failedResult.error.message));
  }
  const productsById = new Map(
    results.flatMap((result) => result.data ?? []).map((product) => [product.id, product])
  );
  const products = Array.from(productsById.values());
  const categoryIds = Array.from(
    new Set(products.map((product) => product.categoria_id).filter(Boolean))
  );
  const { data: categories, error: categoriesError } = categoryIds.length
    ? await supabase
        .from("categorias_refacciones")
        .select("id, nombre")
        .in("id", categoryIds)
    : { data: [], error: null };
  if (categoriesError) throw new Error(explainPosDatabaseError(categoriesError.message));
  const categoryNames = new Map((categories ?? []).map((category) => [category.id, category.nombre]));
  return products
    .map((product) => ({
      ...product,
      costo: actor.nivel_jerarquia <= 2 ? Number(product.costo) : null,
      precio: Number(product.precio),
      stock_actual: Number(product.stock_actual),
      stock_minimo: Number(product.stock_minimo),
      categoria: product.categoria_id
        ? categoryNames.get(product.categoria_id) ?? null
        : null,
    }))
    .sort((left, right) => left.nombre.localeCompare(right.nombre, "es"));
}

export async function createPosProductAction(input: {
  nombre: string;
  categoria: string;
  marca: string;
  sku: string;
  codigo_barras: string;
  costo: number;
  precio: number;
  stock_inicial: number;
  stock_minimo: number;
  imagen_url: string;
}) {
  if (!input || typeof input !== "object") {
    throw new Error("Los datos del producto no son válidos.");
  }
  const actor = await requirePosActor(2);
  const nombre = requireValue(input.nombre, "El nombre", 160);
  const categoria = optionalText(input.categoria, 80, "La categoría");
  const marca = optionalText(input.marca, 80, "La marca");
  const sku = optionalText(input.sku, 60, "El SKU");
  const codigoBarras = optionalText(input.codigo_barras, 80, "El código de barras");
  const imagenUrl = validateProductImageUrl(input.imagen_url);
  const { costo, precio, stock_inicial: stockInicial, stock_minimo: stockMinimo } = input;

  if (!Number.isFinite(costo) || costo < 0 || !Number.isFinite(precio) || precio <= 0) {
    throw new Error("El costo no puede ser negativo y el precio debe ser mayor que cero.");
  }
  if (
    !Number.isSafeInteger(stockInicial) ||
    stockInicial < 0 ||
    !Number.isSafeInteger(stockMinimo) ||
    stockMinimo < 0
  ) {
    throw new Error("Las existencias deben ser números enteros iguales o mayores que cero.");
  }

  const supabase = createServerSupabaseClient();
  const { error } = await supabase.rpc("crear_producto_refaccion_con_imagen", {
    p_nombre: nombre,
    p_categoria: categoria,
    p_marca: marca,
    p_sku: sku,
    p_codigo_barras: codigoBarras,
    p_costo: costo,
    p_precio: precio,
    p_stock_inicial: stockInicial,
    p_stock_minimo: stockMinimo,
    p_registrado_por: actor.nombre,
    p_imagen_url: imagenUrl,
  });
  if (error) throw new Error(explainPosDatabaseError(error.message));

  revalidatePath("/productos");
  revalidatePath("/ventas");
  revalidatePath("/dashboard");
}

export async function updatePosProductAction(input: {
  id: string;
  nombre: string;
  categoria: string;
  marca: string;
  sku: string;
  codigo_barras: string;
  costo: number;
  precio: number;
  stock_minimo: number;
  activo: boolean;
  imagen_url: string;
}) {
  if (!input || typeof input !== "object") {
    throw new Error("Los datos del producto no son válidos.");
  }
  await requirePosActor(2);
  const id = requireValue(input.id, "El producto", 80);
  const nombre = requireValue(input.nombre, "El nombre", 160);
  const sku = requireValue(input.sku, "El SKU", 60);
  const codigoBarras = requireValue(input.codigo_barras, "El código de barras", 80);
  const imagenUrl = validateProductImageUrl(input.imagen_url);
  if (
    !Number.isFinite(input.costo) ||
    input.costo < 0 ||
    !Number.isFinite(input.precio) ||
    input.precio <= 0 ||
    !Number.isSafeInteger(input.stock_minimo) ||
    input.stock_minimo < 0
  ) {
    throw new Error("Revisa costo, precio y existencia mínima.");
  }
  if (typeof input.activo !== "boolean") {
    throw new Error("El estado del producto no es válido.");
  }

  const supabase = createServerSupabaseClient();
  const { error } = await supabase.rpc("actualizar_producto_refaccion_con_imagen", {
    p_producto_id: id,
    p_nombre: nombre,
    p_categoria: optionalText(input.categoria, 80, "La categoría"),
    p_marca: optionalText(input.marca, 80, "La marca"),
    p_sku: sku,
    p_codigo_barras: codigoBarras,
    p_costo: input.costo,
    p_precio: input.precio,
    p_stock_minimo: input.stock_minimo,
    p_activo: input.activo,
    p_imagen_url: imagenUrl,
  });
  if (error) throw new Error(explainPosDatabaseError(error.message));

  revalidatePath("/productos");
  revalidatePath("/ventas");
}

export async function uploadPosProductImageAction(formData: FormData): Promise<string> {
  await requirePosActor(2);
  const file = formData.get("image");
  if (!(file instanceof File) || file.size < 1) {
    throw new Error("Selecciona una imagen válida.");
  }
  if (file.size > MAX_PRODUCT_IMAGE_SIZE) {
    throw new Error("La imagen no debe superar 2 MB.");
  }
  if (!(PRODUCT_IMAGE_MIME_TYPES as readonly string[]).includes(file.type)) {
    throw new Error("Usa una imagen JPG, PNG o WebP.");
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const hasJpegSignature =
    bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const hasPngSignature =
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a;
  const hasWebpSignature =
    bytes.length >= 12 &&
    String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
    String.fromCharCode(...bytes.slice(8, 12)) === "WEBP";
  if (
    (file.type === "image/jpeg" && !hasJpegSignature) ||
    (file.type === "image/png" && !hasPngSignature) ||
    (file.type === "image/webp" && !hasWebpSignature)
  ) {
    throw new Error("El archivo seleccionado no contiene una imagen JPG, PNG o WebP válida.");
  }

  const extension = file.type === "image/jpeg" ? "jpg" : file.type === "image/png" ? "png" : "webp";
  const supabase = createServerSupabaseClient();
  const path = `${crypto.randomUUID()}.${extension}`;
  const { error } = await supabase.storage
    .from(PRODUCT_IMAGE_BUCKET)
    .upload(path, bytes, { contentType: file.type, upsert: false });
  if (error) {
    if (error.message.toLowerCase().includes("bucket not found")) {
      throw new Error("No existe el almacenamiento de imágenes. Aplica la migración 20261114110000_refacciones_product_images.sql.");
    }
    console.error("Error guardando la imagen de refacción:", error.message);
    throw new Error("No se pudo guardar la imagen en Supabase Storage.");
  }

  return supabase.storage.from(PRODUCT_IMAGE_BUCKET).getPublicUrl(path).data.publicUrl;
}

export async function deletePosProductImageAction(imageUrl: string): Promise<boolean> {
  await requirePosActor(2);
  const storagePath = getProductImageStoragePath(imageUrl);
  const supabase = createServerSupabaseClient();
  const { data: product, error: productError } = await supabase
    .from("productos_refacciones")
    .select("id")
    .eq("imagen_url", imageUrl)
    .limit(1)
    .maybeSingle();
  if (productError) throw new Error(explainPosDatabaseError(productError.message));
  if (product) return false;

  const { error } = await supabase.storage.from(PRODUCT_IMAGE_BUCKET).remove([storagePath]);
  if (error) {
    console.error("Error eliminando una imagen de refacción:", error.message);
    throw new Error("No se pudo eliminar la imagen anterior de Supabase Storage.");
  }
  return true;
}

export async function adjustPosStockAction(input: {
  producto_id: string;
  stock_nuevo: number;
  detalle: string;
}) {
  if (!input || typeof input !== "object") {
    throw new Error("Los datos del ajuste no son válidos.");
  }
  const actor = await requirePosActor(2);
  const productoId = requireValue(input.producto_id, "El producto", 80);
  if (!Number.isSafeInteger(input.stock_nuevo) || input.stock_nuevo < 0) {
    throw new Error("La existencia debe ser un número entero igual o mayor que cero.");
  }

  const supabase = createServerSupabaseClient();
  const { error } = await supabase.rpc("ajustar_stock_refaccion", {
    p_producto_id: productoId,
    p_stock_nuevo: input.stock_nuevo,
    p_detalle: optionalText(input.detalle, 300, "El motivo del ajuste"),
    p_registrado_por: actor.nombre,
  });
  if (error) throw new Error(explainPosDatabaseError(error.message));

  revalidatePath("/productos");
  revalidatePath("/ventas");
}

export async function createPosSaleAction(input: {
  items: Array<{ producto_id: string; cantidad: number }>;
  metodo_pago: "efectivo" | "tarjeta" | "transferencia";
  recibido: number;
  cliente: string;
}) {
  if (!input || typeof input !== "object") {
    throw new Error("Los datos de la venta no son válidos.");
  }
  const actor = await requirePosActor(3);
  if (!Array.isArray(input.items) || input.items.length < 1 || input.items.length > 100) {
    throw new Error("La venta debe incluir de 1 a 100 productos.");
  }
  const items = input.items.map((item) => {
    if (!item || typeof item !== "object") {
      throw new Error("La lista contiene un producto no válido.");
    }
    const productoId = requireValue(item.producto_id, "El producto", 80);
    if (!Number.isSafeInteger(item.cantidad) || item.cantidad < 1) {
      throw new Error("Las cantidades de la venta deben ser enteros mayores que cero.");
    }
    return { producto_id: productoId, cantidad: item.cantidad };
  });
  if (!["efectivo", "tarjeta", "transferencia"].includes(input.metodo_pago)) {
    throw new Error("Selecciona un método de pago válido.");
  }
  if (!Number.isFinite(input.recibido) || input.recibido < 0) {
    throw new Error("El importe recibido no es válido.");
  }
  const recibido = Math.round(input.recibido * 100) / 100;
  const cliente = optionalText(input.cliente, 120, "El cliente");

  const supabase = createServerSupabaseClient();
  const { data: activeCut, error: activeCutError } = await supabase
    .from("cortes_caja")
    .select("id")
    .eq("estado", "abierto")
    .maybeSingle();
  if (activeCutError) throw new Error(explainPosDatabaseError(activeCutError.message));
  if (!activeCut?.id) {
    throw new Error("No hay un corte de caja abierto. Abre la caja antes de registrar ventas.");
  }

  const { data, error } = await supabase.rpc("registrar_venta_refacciones_con_corte", {
    p_items: items.map((item) => ({
      producto_id: item.producto_id,
      cantidad: item.cantidad,
    })),
    p_metodo_pago: input.metodo_pago,
    p_recibido: recibido,
    p_cliente: cliente,
    p_vendido_por: actor.nombre,
    p_corte_id: activeCut.id,
  });
  if (error) throw new Error(explainPosDatabaseError(error.message));

  const receipt = Array.isArray(data) ? data[0] : data;
  if (!receipt?.venta_id || !receipt.folio) {
    throw new Error("La base de datos no confirmó la venta. Revisa el historial antes de reintentar.");
  }

  revalidatePath("/ventas");
  revalidatePath("/ventas/historial");
  revalidatePath("/caja/cortes");
  revalidatePath("/productos");
  revalidatePath("/dashboard");

  const [{ data: savedSale, error: savedSaleError }, { data: savedLines, error: savedLinesError }] =
    await Promise.all([
      supabase
        .from("ventas_refacciones")
        .select("created_at")
        .eq("id", receipt.venta_id)
        .maybeSingle(),
      supabase
        .from("detalle_ventas_refacciones")
        .select("sku, codigo_barras, nombre_producto, cantidad, precio_unitario, total_linea")
        .eq("venta_id", receipt.venta_id)
        .order("nombre_producto", { ascending: true }),
    ]);
  if (savedSaleError || savedLinesError || !savedSale || !savedLines?.length) {
    const detail = savedSaleError?.message || savedLinesError?.message || "No se encontró el detalle de la venta.";
    console.error(`Venta #${receipt.folio} registrada, pero no se pudo recuperar el ticket:`, detail);
    throw new Error(
      `La venta #${receipt.folio} sí quedó registrada, pero no se pudo recuperar su ticket. No repitas el cobro; consulta el historial de ventas. Detalle: ${detail}`
    );
  }

  return {
    id: String(receipt.venta_id),
    folio: Number(receipt.folio),
    total: Number(receipt.total),
    recibido: Number(receipt.recibido),
    cambio: Number(receipt.cambio),
    vendedor: actor.nombre,
    createdAt: savedSale.created_at,
    lines: savedLines.map((line) => ({
      nombre: line.nombre_producto,
      sku: line.sku,
      codigo_barras: line.codigo_barras,
      cantidad: Number(line.cantidad),
      precio: Number(line.precio_unitario),
      importe: Number(line.total_linea),
    })),
  };
}

export async function getPosOverviewAction(): Promise<PosOverview> {
  await requirePosActor(4);
  const supabase = createServerSupabaseClient();
  const { data, error } = await supabase.rpc("resumen_pos_refacciones");
  if (error) throw new Error(explainPosDatabaseError(error.message));
  const summary = Array.isArray(data) ? data[0] : data;
  if (!summary) {
    throw new Error("No se pudo obtener el resumen del punto de venta.");
  }
  return {
    productos_activos: Number(summary.productos_activos),
    stock_bajo: Number(summary.stock_bajo),
    unidades_en_stock: Number(summary.unidades_en_stock),
    ventas_hoy: Number(summary.ventas_hoy),
    total_ventas_hoy: Number(summary.total_ventas_hoy),
  };
}

export async function getPosSalesAction(): Promise<PosSaleWithLines[]> {
  await requirePosActor(2);
  const supabase = createServerSupabaseClient();
  const { data: sales, error } = await supabase
    .from("ventas_refacciones")
    .select("id, folio, cliente, metodo_pago, subtotal, total, recibido, cambio, vendido_por, created_at")
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw new Error(explainPosDatabaseError(error.message));
  if (!sales?.length) return [];

  const { data: details, error: detailsError } = await supabase
    .from("detalle_ventas_refacciones")
    .select("id, venta_id, sku, codigo_barras, nombre_producto, cantidad, precio_unitario, total_linea")
    .in("venta_id", sales.map((sale) => sale.id));
  if (detailsError) throw new Error(explainPosDatabaseError(detailsError.message));
  const detailsBySale = new Map<string, PosSaleLine[]>();
  for (const detail of details ?? []) {
    const lines = detailsBySale.get(detail.venta_id) ?? [];
    lines.push({
      ...detail,
      cantidad: Number(detail.cantidad),
      precio_unitario: Number(detail.precio_unitario),
      total_linea: Number(detail.total_linea),
    });
    detailsBySale.set(detail.venta_id, lines);
  }

  return sales.map((sale) => ({
    ...sale,
    folio: Number(sale.folio),
    subtotal: Number(sale.subtotal),
    total: Number(sale.total),
    recibido: Number(sale.recibido),
    cambio: Number(sale.cambio),
    detalles: detailsBySale.get(sale.id) ?? [],
  }));
}
