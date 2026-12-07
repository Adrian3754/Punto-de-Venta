"use server";

import { createServerSupabaseClient } from "@/lib/supabase";
import type { Perfil } from "@/components/actions/usuarios.actions";
import {
  clearServerEmployeeSession,
  setServerEmployeeSession,
} from "@/lib/serverEmployeeSession";

export async function validateEmpleadoLoginAction(numeroEmpleado: string): Promise<Perfil> {
  const empleadoCode = numeroEmpleado.trim();
  if (!empleadoCode) {
    throw new Error("Ingresa el código de empleado del gafete.");
  }

  const supabase = createServerSupabaseClient();
  const { data, error } = await supabase
    .from("perfiles")
    .select("id, nombre, telefono, numero_empleado, cargo, nivel_jerarquia, rol")
    .ilike("numero_empleado", empleadoCode)
    .limit(1)
    .maybeSingle();

  if (error) {
    console.error("Error validando el código de empleado:", error.message);
    throw new Error("No se pudo validar el empleado en la base de datos.");
  }

  if (!data?.numero_empleado) {
    throw new Error("Código de empleado no encontrado. Verifica la información e inténtalo de nuevo.");
  }

  await setServerEmployeeSession(data.numero_empleado);
  return data as Perfil;
}

export async function clearEmployeeSessionAction() {
  await clearServerEmployeeSession();
}
