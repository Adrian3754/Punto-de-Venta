"use client";

import JsBarcode from "jsbarcode";
import { useEffect, useRef } from "react";

export default function BarcodeSvg({
  value,
  className = "",
}: {
  value: string;
  className?: string;
}) {
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    if (!svgRef.current) return;
    try {
      JsBarcode(svgRef.current, value, {
        format: "CODE128",
        displayValue: false,
        margin: 0,
        height: 36,
        width: 1.5,
      });
    } catch (error: unknown) {
      console.error(`No se pudo generar el código de barras ${value}:`, error);
      svgRef.current.replaceChildren();
    }
  }, [value]);

  return <svg ref={svgRef} className={className} aria-label={`Código de barras ${value}`} />;
}
