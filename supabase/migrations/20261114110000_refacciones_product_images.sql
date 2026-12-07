alter table public.productos_refacciones
  add column if not exists imagen_url text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'refacciones-productos',
  'refacciones-productos',
  true,
  2097152,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create or replace function public.crear_producto_refaccion_con_imagen(
  p_nombre text,
  p_categoria text,
  p_marca text,
  p_sku text,
  p_codigo_barras text,
  p_costo numeric,
  p_precio numeric,
  p_stock_inicial integer,
  p_stock_minimo integer,
  p_registrado_por text,
  p_imagen_url text
)
returns public.productos_refacciones
language plpgsql
security definer
set search_path = public
as $$
declare
  v_producto public.productos_refacciones%rowtype;
begin
  v_producto := public.crear_producto_refaccion(
    p_nombre,
    p_categoria,
    p_marca,
    p_sku,
    p_codigo_barras,
    p_costo,
    p_precio,
    p_stock_inicial,
    p_stock_minimo,
    p_registrado_por
  );

  update public.productos_refacciones
  set imagen_url = p_imagen_url
  where id = v_producto.id
  returning * into v_producto;

  return v_producto;
end;
$$;

create or replace function public.actualizar_producto_refaccion_con_imagen(
  p_producto_id uuid,
  p_nombre text,
  p_categoria text,
  p_marca text,
  p_sku text,
  p_codigo_barras text,
  p_costo numeric,
  p_precio numeric,
  p_stock_minimo integer,
  p_activo boolean,
  p_imagen_url text
)
returns public.productos_refacciones
language plpgsql
security definer
set search_path = public
as $$
declare
  v_producto public.productos_refacciones%rowtype;
begin
  v_producto := public.actualizar_producto_refaccion(
    p_producto_id,
    p_nombre,
    p_categoria,
    p_marca,
    p_sku,
    p_codigo_barras,
    p_costo,
    p_precio,
    p_stock_minimo,
    p_activo
  );

  update public.productos_refacciones
  set imagen_url = p_imagen_url,
      updated_at = now()
  where id = v_producto.id
  returning * into v_producto;

  return v_producto;
end;
$$;

revoke all on function public.crear_producto_refaccion_con_imagen(text, text, text, text, text, numeric, numeric, integer, integer, text, text)
  from public, anon, authenticated;
revoke all on function public.actualizar_producto_refaccion_con_imagen(uuid, text, text, text, text, text, numeric, numeric, integer, boolean, text)
  from public, anon, authenticated;
grant execute on function public.crear_producto_refaccion_con_imagen(text, text, text, text, text, numeric, numeric, integer, integer, text, text)
  to service_role;
grant execute on function public.actualizar_producto_refaccion_con_imagen(uuid, text, text, text, text, text, numeric, numeric, integer, boolean, text)
  to service_role;
