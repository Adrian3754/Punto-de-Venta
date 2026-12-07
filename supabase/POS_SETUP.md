# Configuración del punto de venta

## Respaldo y migración

1. Antes de cambiar la configuración, crea y verifica un respaldo del proyecto Supabase actual.
2. Abre el **SQL Editor** del proyecto que usará el POS.
3. Ejecuta las migraciones del proyecto en orden: `20261114090000_moto_parts_pos.sql`, `20261114110000_refacciones_product_images.sql` y `20261114130000_cortes_caja.sql`.
4. Comprueba que estén creadas las tablas `productos_refacciones`, `categorias_refacciones`, `ventas_refacciones`, `detalle_ventas_refacciones`, `movimientos_refacciones`, `cortes_caja` y `movimientos_caja`, y que `productos_refacciones` tenga la columna `imagen_url`.

La migración es aditiva: no borra tablas ni registros anteriores. Si el proyecto ya tiene `perfiles` e `invitaciones`, conserva esas tablas; si faltan, crea el esquema mínimo que usa el acceso de empleados y la administración de usuarios.

Si el POS ya está instalado, ejecuta las migraciones incrementales que aún no hayas aplicado. La migración de imágenes habilita fotos JPG, PNG y WebP de hasta 2 MB; la migración de cortes agrega caja compartida y exige un corte abierto antes de cobrar. Las ventas anteriores se conservan y no se asignan retroactivamente a ningún corte.

## Si vas a usar un proyecto Supabase nuevo

El esquema nuevo inicia vacío; los productos y las ventas anteriores no se copian automáticamente.

1. Crea el proyecto Supabase y ejecuta la migración anterior.
2. En la configuración local y de producción, apunta `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` y `SUPABASE_SERVICE_ROLE_KEY` al nuevo proyecto. Configura también un `EMPLOYEE_SESSION_SECRET` aleatorio y privado. Nunca publiques la clave de servidor.
3. Si no importaste perfiles existentes, registra al administrador inicial desde el SQL Editor:

   ```sql
   insert into public.perfiles (nombre, numero_empleado, cargo, nivel_jerarquia, rol)
   values ('Administrador', 'ADM-001', 'Administración', 1, 'Administrador');
   ```

   Cambia `ADM-001` por el código que usarás para entrar. Después podrás gestionar los empleados desde **Usuarios y permisos**.
4. Verifica el acceso y registra un producto de prueba antes de cargar el catálogo real.

Cambiar las variables de entorno cambia a qué base apunta la aplicación; no traslada datos por sí solo. Exporta e importa primero los perfiles que debas conservar. No elimines el proyecto anterior hasta validar ventas, inventario y usuarios en el nuevo.

## Uso del inventario y la caja

- Los niveles 1 y 2 pueden registrar/editar productos y ajustar existencias. El nivel 3 puede vender y consultar productos. El nivel 4 conserva acceso al resumen.
- Si no proporcionas un SKU o código de barras, la base genera uno único con prefijo `RFX-`. Se representa en formato Code 128; un lector USB tipo teclado puede buscarlo en la caja.
- Las existencias son piezas enteras. Las ventas bloquean y descuentan el stock en una sola transacción; si no alcanza la existencia, la venta completa se rechaza.
- Los ajustes guardan quién los realizó, el stock anterior/nuevo y el motivo. El detalle de venta conserva nombre, SKU, código, cantidad y precio al momento de cobrar.
- Los pagos en efectivo calculan cambio. Tarjeta y transferencia solo se registran como método de pago: no se conecta una terminal ni se procesa el pago. No se generan CFDI.
- La caja es compartida y solo puede tener un corte abierto a la vez. Se registra el fondo inicial, las ventas por método de pago, entradas/retiros y quién abre/cierra. El efectivo esperado es fondo inicial + ventas en efectivo + entradas - retiros; la diferencia es efectivo contado - efectivo esperado. Una vez cerrado el corte, ya no admite ventas ni movimientos. El cierre se puede imprimir.

## Reversión segura

Si necesitas volver temporalmente al código anterior, revierte el despliegue o las variables de entorno. No borres las tablas del POS ni las tablas previas: así puedes conservar las ventas ya realizadas mientras decides la migración definitiva.
