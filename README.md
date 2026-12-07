# Moto Repuestos · Ventas

Sistema web responsivo para vender refacciones de motocicleta, buscar productos por código de barras, controlar existencias y consultar ventas.

## Requisitos

- Node.js compatible con Next.js 16.
- Un proyecto Supabase con las variables de entorno del sistema y la tabla `perfiles` que utiliza el acceso de empleados.
- Una cuenta de nivel 1 o 2 para registrar productos y ajustar existencias.

## Configuración

1. Instala dependencias con `npm install`.
2. Configura `.env.local` con las credenciales de Supabase que ya usa el proyecto:

   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://tu-proyecto.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=tu-clave-publica
   SUPABASE_SERVICE_ROLE_KEY=tu-clave-secreta-del-servidor
   EMPLOYEE_SESSION_SECRET=un-secreto-aleatorio-largo
   ```

   `SUPABASE_SERVICE_ROLE_KEY` y `EMPLOYEE_SESSION_SECRET` son secretos de servidor: no uses el prefijo `NEXT_PUBLIC_` ni los publiques.

3. Haz un respaldo de Supabase y aplica [la guía y migración del punto de venta](./supabase/POS_SETUP.md).
4. Inicia el sitio con `npm run dev`. Para validar producción usa `npm run lint` y `npm run build`.

## Operación

- `/ventas`: caja, lectura de códigos, cobro e impresión de tickets en formato térmico.
- `/caja/cortes`: apertura compartida, movimientos de efectivo, cierre e impresión del corte.
- `/productos`: catálogo, fotos, códigos de barras y existencias.
- `/ventas/historial`: últimas ventas (nivel 1 o 2).
- `/dashboard`: resumen diario.

En un navegador compatible, puedes instalar el POS desde la opción **Instalar aplicación** del menú del navegador. La PWA conserva las alertas visuales dentro de la aplicación, pero no ofrece notificaciones push ni operación sin conexión; para vender y consultar inventario se necesita internet.

Los códigos internos se generan para Code 128; se pueden imprimir con impresoras de etiquetas compatibles. Los lectores USB que se comportan como teclado funcionan en el campo de búsqueda. El sistema registra pagos con tarjeta o transferencia, pero no procesa cobros electrónicos ni emite CFDI.

Este repositorio conserva únicamente la migración del POS. Aplicarla agrega sus tablas y **no elimina** las tablas ni los datos que ya existan en Supabase; la limpieza del código local no modifica la base remota.
