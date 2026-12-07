import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Moto Repuestos | Punto de venta",
    short_name: "Moto Repuestos",
    description: "Ventas e inventario de refacciones para motocicleta.",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#f4f6fa",
    theme_color: "#075985",
    categories: ["business", "productivity"],
    icons: [
      {
        src: "/icons/moto-repuestos-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/moto-repuestos-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
