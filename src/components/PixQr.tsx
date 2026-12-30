"use client";

import QRCode from "qrcode";
import { useEffect, useState } from "react";

/** QR Code do Pix, desenhado no navegador a partir do "copia e cola". */
export function PixQr({ code }: { code: string }) {
  const [svg, setSvg] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    QRCode.toString(code, { type: "svg", margin: 2, errorCorrectionLevel: "M" })
      .then((s) => alive && setSvg(s))
      .catch(() => alive && setSvg(null));
    return () => {
      alive = false;
    };
  }, [code]);
  return (
    <div
      className="pix-qr"
      role="img"
      aria-label="QR Code do Pix"
      // SVG gerado pela biblioteca (o código vira módulos do QR, nunca HTML).
      dangerouslySetInnerHTML={svg ? { __html: svg } : undefined}
    />
  );
}
