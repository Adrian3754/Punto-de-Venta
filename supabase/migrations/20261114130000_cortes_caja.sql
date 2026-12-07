create table if not exists public.cortes_caja (
  id uuid primary key default gen_random_uuid(),
  folio bigint generated always as identity unique,
  estado text not null default 'abierto'
    check (estado in ('abierto', 'cerrado')),
  monto_inicial numeric(12, 2) not null check (monto_inicial >= 0),
  ventas_efectivo numeric(12, 2) not null default 0,
  ventas_tarjeta numeric(12, 2) not null default 0,
  ventas_transferencia numeric(12, 2) not null default 0,
  entradas numeric(12, 2) not null default 0,
  retiros numeric(12, 2) not null default 0,
  efectivo_esperado numeric(12, 2) not null default 0,
  efectivo_contado numeric(12, 2),
  diferencia numeric(12, 2),
  numero_ventas integer not null default 0,
  abierto_por text not null,
  cerrado_por text,
  abierto_en timestamptz not null default now(),
  cerrado_en timestamptz,
  constraint cortes_caja_cierre_consistente check (
    (estado = 'abierto' and cerrado_en is null and efectivo_contado is null and cerrado_por is null)
    or
    (estado = 'cerrado' and cerrado_en is not null and efectivo_contado is not null and cerrado_por is not null)
  )
);

create unique index if not exists cortes_caja_una_abierta_idx
  on public.cortes_caja (estado)
  where estado = 'abierto';

create index if not exists cortes_caja_cerrado_en_idx
  on public.cortes_caja (cerrado_en desc)
  where estado = 'cerrado';

create table if not exists public.movimientos_caja (
  id uuid primary key default gen_random_uuid(),
  corte_id uuid not null references public.cortes_caja(id),
  tipo text not null check (tipo in ('entrada', 'retiro')),
  monto numeric(12, 2) not null check (monto > 0),
  detalle text not null,
  registrado_por text not null,
  created_at timestamptz not null default now()
);

create index if not exists movimientos_caja_corte_fecha_idx
  on public.movimientos_caja (corte_id, created_at desc);

alter table public.ventas_refacciones
  add column if not exists corte_id uuid references public.cortes_caja(id);

create index if not exists ventas_refacciones_corte_idx
  on public.ventas_refacciones (corte_id, created_at desc)
  where corte_id is not null;

alter table public.cortes_caja enable row level security;
alter table public.movimientos_caja enable row level security;
revoke all on public.cortes_caja from anon, authenticated;
revoke all on public.movimientos_caja from anon, authenticated;
grant all on public.cortes_caja to service_role;
grant all on public.movimientos_caja to service_role;

create or replace function public.abrir_corte_caja(
  p_monto_inicial numeric,
  p_abierto_por text
)
returns public.cortes_caja
language plpgsql
security definer
set search_path = public
as $$
declare
  v_corte public.cortes_caja%rowtype;
begin
  if p_monto_inicial is null or p_monto_inicial < 0 then
    raise exception 'El fondo inicial debe ser igual o mayor que cero.';
  end if;
  if nullif(trim(p_abierto_por), '') is null then
    raise exception 'No se pudo identificar al empleado que abre la caja.';
  end if;

  insert into public.cortes_caja (monto_inicial, efectivo_esperado, abierto_por)
  values (p_monto_inicial, p_monto_inicial, trim(p_abierto_por))
  returning * into v_corte;

  return v_corte;
exception
  when unique_violation then
    raise exception 'Ya existe una caja abierta. Cierra el corte actual antes de abrir otro.';
end;
$$;

create or replace function public.registrar_movimiento_caja(
  p_corte_id uuid,
  p_tipo text,
  p_monto numeric,
  p_detalle text,
  p_registrado_por text
)
returns public.movimientos_caja
language plpgsql
security definer
set search_path = public
as $$
declare
  v_estado text;
  v_monto_inicial numeric(12, 2);
  v_efectivo_actual numeric(12, 2);
  v_movimiento public.movimientos_caja%rowtype;
begin
  if p_tipo is null or p_tipo not in ('entrada', 'retiro') then
    raise exception 'El tipo de movimiento no es válido.';
  end if;
  if p_monto is null or p_monto <= 0 then
    raise exception 'El importe debe ser mayor que cero.';
  end if;
  if nullif(trim(p_detalle), '') is null or length(trim(p_detalle)) > 250 then
    raise exception 'Escribe el motivo del movimiento (máximo 250 caracteres).';
  end if;
  if nullif(trim(p_registrado_por), '') is null then
    raise exception 'No se pudo identificar al empleado.';
  end if;

  select estado, monto_inicial into v_estado, v_monto_inicial
  from public.cortes_caja
  where id = p_corte_id
  for update;
  if not found or v_estado <> 'abierto' then
    raise exception 'El corte ya está cerrado o no existe.';
  end if;

  select v_monto_inicial
    + coalesce((
      select sum(total)
      from public.ventas_refacciones
      where corte_id = p_corte_id and metodo_pago = 'efectivo'
    ), 0)
    + coalesce((
      select sum(monto)
      from public.movimientos_caja
      where corte_id = p_corte_id and tipo = 'entrada'
    ), 0)
    - coalesce((
      select sum(monto)
      from public.movimientos_caja
      where corte_id = p_corte_id and tipo = 'retiro'
    ), 0)
  into v_efectivo_actual;

  if p_tipo = 'retiro' and p_monto > v_efectivo_actual then
    raise exception 'El retiro supera el efectivo esperado disponible en caja (%).', v_efectivo_actual;
  end if;

  insert into public.movimientos_caja (corte_id, tipo, monto, detalle, registrado_por)
  values (p_corte_id, p_tipo, p_monto, trim(p_detalle), trim(p_registrado_por))
  returning * into v_movimiento;

  return v_movimiento;
end;
$$;

create or replace function public.cerrar_corte_caja(
  p_corte_id uuid,
  p_efectivo_contado numeric,
  p_cerrado_por text
)
returns public.cortes_caja
language plpgsql
security definer
set search_path = public
as $$
declare
  v_corte public.cortes_caja%rowtype;
  v_numero_ventas integer;
  v_ventas_efectivo numeric(12, 2);
  v_ventas_tarjeta numeric(12, 2);
  v_ventas_transferencia numeric(12, 2);
  v_entradas numeric(12, 2);
  v_retiros numeric(12, 2);
  v_efectivo_esperado numeric(12, 2);
begin
  if p_efectivo_contado is null or p_efectivo_contado < 0 then
    raise exception 'El efectivo contado debe ser igual o mayor que cero.';
  end if;
  if nullif(trim(p_cerrado_por), '') is null then
    raise exception 'No se pudo identificar al empleado que cierra la caja.';
  end if;

  select * into v_corte
  from public.cortes_caja
  where id = p_corte_id
  for update;
  if not found or v_corte.estado <> 'abierto' then
    raise exception 'El corte ya está cerrado o no existe.';
  end if;

  select
    count(*)::integer,
    coalesce(sum(total) filter (where metodo_pago = 'efectivo'), 0),
    coalesce(sum(total) filter (where metodo_pago = 'tarjeta'), 0),
    coalesce(sum(total) filter (where metodo_pago = 'transferencia'), 0)
  into v_numero_ventas, v_ventas_efectivo, v_ventas_tarjeta, v_ventas_transferencia
  from public.ventas_refacciones
  where corte_id = p_corte_id;

  select
    coalesce(sum(monto) filter (where tipo = 'entrada'), 0),
    coalesce(sum(monto) filter (where tipo = 'retiro'), 0)
  into v_entradas, v_retiros
  from public.movimientos_caja
  where corte_id = p_corte_id;

  v_efectivo_esperado := v_corte.monto_inicial + v_ventas_efectivo + v_entradas - v_retiros;

  update public.cortes_caja
  set estado = 'cerrado',
      ventas_efectivo = v_ventas_efectivo,
      ventas_tarjeta = v_ventas_tarjeta,
      ventas_transferencia = v_ventas_transferencia,
      entradas = v_entradas,
      retiros = v_retiros,
      efectivo_esperado = v_efectivo_esperado,
      efectivo_contado = p_efectivo_contado,
      diferencia = p_efectivo_contado - v_efectivo_esperado,
      numero_ventas = v_numero_ventas,
      cerrado_por = trim(p_cerrado_por),
      cerrado_en = now()
  where id = p_corte_id
  returning * into v_corte;

  return v_corte;
end;
$$;

create or replace function public.resumen_corte_caja(p_corte_id uuid)
returns table (
  ventas_efectivo numeric,
  ventas_tarjeta numeric,
  ventas_transferencia numeric,
  entradas numeric,
  retiros numeric,
  efectivo_esperado numeric,
  numero_ventas bigint
)
language sql
stable
security definer
set search_path = public
as $$
  select
    coalesce(s.ventas_efectivo, 0),
    coalesce(s.ventas_tarjeta, 0),
    coalesce(s.ventas_transferencia, 0),
    coalesce(m.entradas, 0),
    coalesce(m.retiros, 0),
    c.monto_inicial + coalesce(s.ventas_efectivo, 0)
      + coalesce(m.entradas, 0) - coalesce(m.retiros, 0),
    coalesce(s.numero_ventas, 0)
  from public.cortes_caja as c
  left join lateral (
    select
      count(*) as numero_ventas,
      sum(total) filter (where metodo_pago = 'efectivo') as ventas_efectivo,
      sum(total) filter (where metodo_pago = 'tarjeta') as ventas_tarjeta,
      sum(total) filter (where metodo_pago = 'transferencia') as ventas_transferencia
    from public.ventas_refacciones
    where corte_id = c.id
  ) as s on true
  left join lateral (
    select
      sum(monto) filter (where tipo = 'entrada') as entradas,
      sum(monto) filter (where tipo = 'retiro') as retiros
    from public.movimientos_caja
    where corte_id = c.id
  ) as m on true
  where c.id = p_corte_id and c.estado = 'abierto';
$$;

create or replace function public.registrar_venta_refacciones_con_corte(
  p_items jsonb,
  p_metodo_pago text,
  p_recibido numeric,
  p_cliente text,
  p_vendido_por text,
  p_corte_id uuid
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
  v_estado text;
  v_venta record;
begin
  select estado into v_estado
  from public.cortes_caja
  where id = p_corte_id
  for update;
  if not found or v_estado <> 'abierto' then
    raise exception 'No hay un corte de caja abierto. Abre la caja antes de registrar ventas.';
  end if;

  select * into v_venta
  from public.registrar_venta_refacciones(
    p_items,
    p_metodo_pago,
    p_recibido,
    p_cliente,
    p_vendido_por
  );

  update public.ventas_refacciones
  set corte_id = p_corte_id
  where id = v_venta.venta_id;

  return query
  select v_venta.venta_id, v_venta.folio, v_venta.subtotal,
         v_venta.total, v_venta.recibido, v_venta.cambio;
end;
$$;

revoke all on function public.abrir_corte_caja(numeric, text)
  from public, anon, authenticated;
revoke all on function public.registrar_movimiento_caja(uuid, text, numeric, text, text)
  from public, anon, authenticated;
revoke all on function public.cerrar_corte_caja(uuid, numeric, text)
  from public, anon, authenticated;
revoke all on function public.resumen_corte_caja(uuid)
  from public, anon, authenticated;
revoke all on function public.registrar_venta_refacciones_con_corte(jsonb, text, numeric, text, text, uuid)
  from public, anon, authenticated;
grant execute on function public.abrir_corte_caja(numeric, text) to service_role;
grant execute on function public.registrar_movimiento_caja(uuid, text, numeric, text, text) to service_role;
grant execute on function public.cerrar_corte_caja(uuid, numeric, text) to service_role;
grant execute on function public.resumen_corte_caja(uuid) to service_role;
grant execute on function public.registrar_venta_refacciones_con_corte(jsonb, text, numeric, text, text, uuid)
  to service_role;
