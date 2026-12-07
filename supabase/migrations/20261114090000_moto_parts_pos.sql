do $$
begin
  if to_regclass('public.perfiles') is null then
    create table public.perfiles (
      id uuid primary key default gen_random_uuid(),
      nombre text,
      telefono text,
      numero_empleado text not null unique,
      cargo text,
      nivel_jerarquia integer not null default 3
        check (nivel_jerarquia between 1 and 4),
      rol text not null default 'Operador'
        check (rol in ('Administrador', 'Encargado', 'Operador')),
      created_at timestamptz not null default now()
    );
    alter table public.perfiles enable row level security;
    revoke all on public.perfiles from anon, authenticated;
    grant all on public.perfiles to service_role;
  end if;
end;
$$;

do $$
begin
  if to_regclass('public.invitaciones') is null then
    create table public.invitaciones (
      id uuid primary key default gen_random_uuid(),
      email text not null unique,
      rol text not null check (rol in ('Encargado', 'Operador')),
      numero_empleado text not null unique,
      cargo text not null,
      telefono text,
      nivel_jerarquia integer not null check (nivel_jerarquia between 2 and 4),
      token uuid not null unique,
      created_at timestamptz not null default now()
    );
    alter table public.invitaciones enable row level security;
    revoke all on public.invitaciones from anon, authenticated;
    grant all on public.invitaciones to service_role;
  end if;
end;
$$;

create sequence if not exists public.refacciones_sku_seq start with 1;
create sequence if not exists public.refacciones_barcode_seq start with 1;

create table if not exists public.categorias_refacciones (
  id uuid primary key default gen_random_uuid(),
  nombre text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists public.productos_refacciones (
  id uuid primary key default gen_random_uuid(),
  sku text not null unique,
  codigo_barras text not null unique,
  nombre text not null,
  marca text,
  categoria_id uuid references public.categorias_refacciones(id),
  costo numeric(12, 2) not null default 0 check (costo >= 0),
  precio numeric(12, 2) not null check (precio > 0),
  stock_actual integer not null default 0 check (stock_actual >= 0),
  stock_minimo integer not null default 0 check (stock_minimo >= 0),
  activo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.ventas_refacciones (
  id uuid primary key default gen_random_uuid(),
  folio bigint generated always as identity unique,
  cliente text,
  metodo_pago text not null check (metodo_pago in ('efectivo', 'tarjeta', 'transferencia')),
  subtotal numeric(12, 2) not null check (subtotal >= 0),
  total numeric(12, 2) not null check (total >= 0),
  recibido numeric(12, 2) not null check (recibido >= total),
  cambio numeric(12, 2) not null check (cambio >= 0),
  vendido_por text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.detalle_ventas_refacciones (
  id uuid primary key default gen_random_uuid(),
  venta_id uuid not null references public.ventas_refacciones(id),
  producto_id uuid references public.productos_refacciones(id),
  sku text not null,
  codigo_barras text not null,
  nombre_producto text not null,
  cantidad integer not null check (cantidad > 0),
  precio_unitario numeric(12, 2) not null check (precio_unitario >= 0),
  total_linea numeric(12, 2) not null check (total_linea >= 0)
);

create table if not exists public.movimientos_refacciones (
  id uuid primary key default gen_random_uuid(),
  producto_id uuid not null references public.productos_refacciones(id),
  tipo text not null check (tipo in ('entrada', 'ajuste', 'venta')),
  cantidad integer not null check (cantidad <> 0),
  stock_anterior integer not null check (stock_anterior >= 0),
  stock_nuevo integer not null check (stock_nuevo >= 0),
  detalle text,
  registrado_por text not null,
  venta_id uuid references public.ventas_refacciones(id),
  created_at timestamptz not null default now()
);

create index if not exists productos_refacciones_nombre_idx
  on public.productos_refacciones (lower(nombre));
create index if not exists productos_refacciones_stock_idx
  on public.productos_refacciones (activo, stock_actual, stock_minimo);
create index if not exists ventas_refacciones_created_at_idx
  on public.ventas_refacciones (created_at desc);
create index if not exists detalle_ventas_refacciones_venta_idx
  on public.detalle_ventas_refacciones (venta_id);
create index if not exists movimientos_refacciones_producto_fecha_idx
  on public.movimientos_refacciones (producto_id, created_at desc);

alter table public.categorias_refacciones enable row level security;
alter table public.productos_refacciones enable row level security;
alter table public.ventas_refacciones enable row level security;
alter table public.detalle_ventas_refacciones enable row level security;
alter table public.movimientos_refacciones enable row level security;

revoke all on public.categorias_refacciones from anon, authenticated;
revoke all on public.productos_refacciones from anon, authenticated;
revoke all on public.ventas_refacciones from anon, authenticated;
revoke all on public.detalle_ventas_refacciones from anon, authenticated;
revoke all on public.movimientos_refacciones from anon, authenticated;
grant all on public.categorias_refacciones to service_role;
grant all on public.productos_refacciones to service_role;
grant all on public.ventas_refacciones to service_role;
grant all on public.detalle_ventas_refacciones to service_role;
grant all on public.movimientos_refacciones to service_role;
grant usage, select on sequence public.refacciones_sku_seq to service_role;
grant usage, select on sequence public.refacciones_barcode_seq to service_role;

create or replace function public.crear_producto_refaccion(
  p_nombre text,
  p_categoria text,
  p_marca text,
  p_sku text,
  p_codigo_barras text,
  p_costo numeric,
  p_precio numeric,
  p_stock_inicial integer,
  p_stock_minimo integer,
  p_registrado_por text
)
returns public.productos_refacciones
language plpgsql
security definer
set search_path = public
as $$
declare
  v_producto public.productos_refacciones%rowtype;
  v_categoria_id uuid;
  v_nombre_categoria text;
begin
  if nullif(trim(p_nombre), '') is null or length(trim(p_nombre)) > 160 then
    raise exception 'El nombre del producto es obligatorio y debe tener máximo 160 caracteres.';
  end if;
  if p_costo is null or p_costo < 0 or p_precio is null or p_precio <= 0 then
    raise exception 'El costo no puede ser negativo y el precio debe ser mayor que cero.';
  end if;
  if p_stock_inicial is null or p_stock_inicial < 0
     or p_stock_minimo is null or p_stock_minimo < 0 then
    raise exception 'Las existencias no pueden ser negativas.';
  end if;
  if nullif(trim(p_registrado_por), '') is null then
    raise exception 'No se pudo identificar al usuario que registra el producto.';
  end if;

  v_nombre_categoria := nullif(lower(trim(p_categoria)), '');
  if v_nombre_categoria is not null then
    insert into public.categorias_refacciones (nombre)
    values (v_nombre_categoria)
    on conflict (nombre) do nothing
    returning id into v_categoria_id;

    if v_categoria_id is null then
      select id into v_categoria_id
      from public.categorias_refacciones
      where nombre = v_nombre_categoria;
    end if;
  end if;

  insert into public.productos_refacciones (
    sku, codigo_barras, nombre, marca, categoria_id, costo, precio,
    stock_actual, stock_minimo
  )
  values (
    coalesce(nullif(trim(p_sku), ''), 'RFX-' || lpad(nextval('public.refacciones_sku_seq')::text, 19, '0')),
    coalesce(nullif(trim(p_codigo_barras), ''), 'RFX-' || lpad(nextval('public.refacciones_barcode_seq')::text, 19, '0')),
    trim(p_nombre), nullif(trim(p_marca), ''), v_categoria_id, p_costo, p_precio,
    p_stock_inicial, p_stock_minimo
  )
  returning * into v_producto;

  if v_producto.stock_actual > 0 then
    insert into public.movimientos_refacciones (
      producto_id, tipo, cantidad, stock_anterior, stock_nuevo, detalle, registrado_por
    )
    values (
      v_producto.id, 'entrada', v_producto.stock_actual, 0,
      v_producto.stock_actual, 'Existencia inicial al registrar el producto.',
      trim(p_registrado_por)
    );
  end if;

  return v_producto;
end;
$$;

create or replace function public.actualizar_producto_refaccion(
  p_producto_id uuid,
  p_nombre text,
  p_categoria text,
  p_marca text,
  p_sku text,
  p_codigo_barras text,
  p_costo numeric,
  p_precio numeric,
  p_stock_minimo integer,
  p_activo boolean
)
returns public.productos_refacciones
language plpgsql
security definer
set search_path = public
as $$
declare
  v_producto public.productos_refacciones%rowtype;
  v_categoria_id uuid;
  v_nombre_categoria text;
begin
  if p_producto_id is null or nullif(trim(p_nombre), '') is null
     or length(trim(p_nombre)) > 160 then
    raise exception 'El producto seleccionado o su nombre no son válidos.';
  end if;
  if nullif(trim(p_sku), '') is null or nullif(trim(p_codigo_barras), '') is null then
    raise exception 'El SKU y el código de barras son obligatorios.';
  end if;
  if p_costo is null or p_costo < 0 or p_precio is null or p_precio <= 0
     or p_stock_minimo is null or p_stock_minimo < 0 then
    raise exception 'Revisa costo, precio y existencia mínima.';
  end if;

  v_nombre_categoria := nullif(lower(trim(p_categoria)), '');
  if v_nombre_categoria is not null then
    insert into public.categorias_refacciones (nombre)
    values (v_nombre_categoria)
    on conflict (nombre) do nothing
    returning id into v_categoria_id;

    if v_categoria_id is null then
      select id into v_categoria_id
      from public.categorias_refacciones
      where nombre = v_nombre_categoria;
    end if;
  end if;

  update public.productos_refacciones
  set nombre = trim(p_nombre),
      categoria_id = v_categoria_id,
      marca = nullif(trim(p_marca), ''),
      sku = trim(p_sku),
      codigo_barras = trim(p_codigo_barras),
      costo = p_costo,
      precio = p_precio,
      stock_minimo = p_stock_minimo,
      activo = p_activo,
      updated_at = now()
  where id = p_producto_id
  returning * into v_producto;

  if not found then
    raise exception 'No se encontró el producto.';
  end if;
  return v_producto;
end;
$$;

create or replace function public.ajustar_stock_refaccion(
  p_producto_id uuid,
  p_stock_nuevo integer,
  p_detalle text,
  p_registrado_por text
)
returns public.productos_refacciones
language plpgsql
security definer
set search_path = public
as $$
declare
  v_producto public.productos_refacciones%rowtype;
  v_stock_anterior integer;
begin
  if p_stock_nuevo is null or p_stock_nuevo < 0 then
    raise exception 'La existencia nueva debe ser igual o mayor que cero.';
  end if;
  if nullif(trim(p_registrado_por), '') is null then
    raise exception 'No se pudo identificar al usuario que registra el ajuste.';
  end if;

  select * into v_producto
  from public.productos_refacciones
  where id = p_producto_id
  for update;
  if not found then
    raise exception 'No se encontró el producto.';
  end if;

  v_stock_anterior := v_producto.stock_actual;
  if p_stock_nuevo = v_stock_anterior then
    raise exception 'La existencia no cambió; captura una cantidad diferente.';
  end if;

  update public.productos_refacciones
  set stock_actual = p_stock_nuevo, updated_at = now()
  where id = p_producto_id
  returning * into v_producto;

  insert into public.movimientos_refacciones (
    producto_id, tipo, cantidad, stock_anterior, stock_nuevo,
    detalle, registrado_por
  )
  values (
    p_producto_id, 'ajuste', p_stock_nuevo - v_stock_anterior,
    v_stock_anterior, p_stock_nuevo, nullif(trim(p_detalle), ''),
    trim(p_registrado_por)
  );
  return v_producto;
end;
$$;

create or replace function public.registrar_venta_refacciones(
  p_items jsonb,
  p_metodo_pago text,
  p_recibido numeric,
  p_cliente text,
  p_vendido_por text
)
returns table (
  venta_id uuid,
  folio bigint,
  subtotal numeric,
  total numeric,
  recibido numeric,
  cambio numeric
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_item record;
  v_producto public.productos_refacciones%rowtype;
  v_venta public.ventas_refacciones%rowtype;
  v_subtotal numeric(12, 2) := 0;
  v_recibido numeric(12, 2);
  v_stock_nuevo integer;
begin
  if jsonb_typeof(p_items) is distinct from 'array' then
    raise exception 'La lista de productos no es válida.';
  end if;
  if jsonb_array_length(p_items) < 1
     or jsonb_array_length(p_items) > 100 then
    raise exception 'La venta debe incluir de 1 a 100 productos.';
  end if;
  if p_metodo_pago is null
     or p_metodo_pago not in ('efectivo', 'tarjeta', 'transferencia') then
    raise exception 'El método de pago no es válido.';
  end if;
  if nullif(trim(p_vendido_por), '') is null then
    raise exception 'No se pudo identificar al vendedor.';
  end if;
  if exists (
    select 1
    from jsonb_to_recordset(p_items) as item(producto_id uuid, cantidad integer)
    where item.producto_id is null or item.cantidad is null or item.cantidad <= 0
  ) then
    raise exception 'La lista contiene productos o cantidades no válidas.';
  end if;

  for v_item in
    select item.producto_id, sum(item.cantidad)::integer as cantidad
    from jsonb_to_recordset(p_items) as item(producto_id uuid, cantidad integer)
    group by item.producto_id
    order by item.producto_id
  loop
    select * into v_producto
    from public.productos_refacciones
    where id = v_item.producto_id and activo = true
    for update;
    if not found then
      raise exception 'Un producto ya no está disponible para venta.';
    end if;
    if v_producto.stock_actual < v_item.cantidad then
      raise exception 'Existencia insuficiente para % (disponible: %, solicitado: %).',
        v_producto.nombre, v_producto.stock_actual, v_item.cantidad;
    end if;
    v_subtotal := v_subtotal + (v_producto.precio * v_item.cantidad);
  end loop;

  v_recibido := case
    when p_metodo_pago = 'efectivo' then p_recibido
    else v_subtotal
  end;
  if v_recibido is null or v_recibido < v_subtotal then
    raise exception 'El pago recibido no cubre el total de la venta.';
  end if;

  insert into public.ventas_refacciones (
    cliente, metodo_pago, subtotal, total, recibido, cambio, vendido_por
  )
  values (
    nullif(trim(p_cliente), ''), p_metodo_pago, v_subtotal, v_subtotal,
    v_recibido, v_recibido - v_subtotal, trim(p_vendido_por)
  )
  returning * into v_venta;

  for v_item in
    select item.producto_id, sum(item.cantidad)::integer as cantidad
    from jsonb_to_recordset(p_items) as item(producto_id uuid, cantidad integer)
    group by item.producto_id
    order by item.producto_id
  loop
    select * into v_producto
    from public.productos_refacciones
    where id = v_item.producto_id
    for update;

    v_stock_nuevo := v_producto.stock_actual - v_item.cantidad;
    update public.productos_refacciones
    set stock_actual = v_stock_nuevo, updated_at = now()
    where id = v_producto.id;

    insert into public.detalle_ventas_refacciones (
      venta_id, producto_id, sku, codigo_barras, nombre_producto,
      cantidad, precio_unitario, total_linea
    )
    values (
      v_venta.id, v_producto.id, v_producto.sku, v_producto.codigo_barras,
      v_producto.nombre, v_item.cantidad, v_producto.precio,
      v_producto.precio * v_item.cantidad
    );

    insert into public.movimientos_refacciones (
      producto_id, tipo, cantidad, stock_anterior, stock_nuevo,
      detalle, registrado_por, venta_id
    )
    values (
      v_producto.id, 'venta', -v_item.cantidad, v_producto.stock_actual,
      v_stock_nuevo, 'Venta #' || v_venta.folio::text, trim(p_vendido_por),
      v_venta.id
    );
  end loop;

  return query
  select v_venta.id, v_venta.folio, v_venta.subtotal,
         v_venta.total, v_venta.recibido, v_venta.cambio;
end;
$$;

create or replace function public.resumen_pos_refacciones()
returns table (
  productos_activos bigint,
  stock_bajo bigint,
  unidades_en_stock bigint,
  ventas_hoy bigint,
  total_ventas_hoy numeric
)
language sql
stable
security definer
set search_path = public
as $$
  select
    count(*) filter (where producto.activo),
    count(*) filter (
      where producto.activo and producto.stock_actual <= producto.stock_minimo
    ),
    coalesce(sum(producto.stock_actual) filter (where producto.activo), 0),
    (
      select count(*)
      from public.ventas_refacciones as venta
      where venta.created_at >= (
        date_trunc('day', now() at time zone 'America/Mexico_City')
        at time zone 'America/Mexico_City'
      )
    ),
    (
      select coalesce(sum(venta.total), 0)
      from public.ventas_refacciones as venta
      where venta.created_at >= (
        date_trunc('day', now() at time zone 'America/Mexico_City')
        at time zone 'America/Mexico_City'
      )
    )
  from public.productos_refacciones as producto;
$$;

revoke all on function public.crear_producto_refaccion(text, text, text, text, text, numeric, numeric, integer, integer, text)
  from public, anon, authenticated;
revoke all on function public.actualizar_producto_refaccion(uuid, text, text, text, text, text, numeric, numeric, integer, boolean)
  from public, anon, authenticated;
revoke all on function public.ajustar_stock_refaccion(uuid, integer, text, text)
  from public, anon, authenticated;
revoke all on function public.registrar_venta_refacciones(jsonb, text, numeric, text, text)
  from public, anon, authenticated;
revoke all on function public.resumen_pos_refacciones()
  from public, anon, authenticated;
grant execute on function public.crear_producto_refaccion(text, text, text, text, text, numeric, numeric, integer, integer, text)
  to service_role;
grant execute on function public.actualizar_producto_refaccion(uuid, text, text, text, text, text, numeric, numeric, integer, boolean)
  to service_role;
grant execute on function public.ajustar_stock_refaccion(uuid, integer, text, text)
  to service_role;
grant execute on function public.registrar_venta_refacciones(jsonb, text, numeric, text, text)
  to service_role;
grant execute on function public.resumen_pos_refacciones()
  to service_role;
