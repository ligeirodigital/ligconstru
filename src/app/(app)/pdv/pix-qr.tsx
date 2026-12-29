"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, Copy } from "lucide-react";
import { pixPayload } from "@/lib/pix";
import { formatMoney } from "@/lib/units";

/** QR Code Pix com o valor. O recebimento é conferido no app do banco. */
export function PixQr({ pix, amount }: { pix: { key: string; name: string; city: string }; amount: number }) {
  const code = useMemo(() => pixPayload({ ...pix, amount }), [pix, amount]);
  const [img, setImg] = useState<{ code: string; url: string } | null>(null);
  const [copied, setCopied] = useState("");

  useEffect(() => {
    let live = true;
    import("qrcode").then((m) => m.toDataURL(code, { margin: 1, width: 440 })).then((url) => { if (live) setImg({ code, url }); });
    return () => { live = false; };
  }, [code]);

  return (
    <div className="space-y-2 rounded-md border border-stone-200 p-3 text-center text-sm">
      {/* nunca mostra o QR de um valor antigo */}
      {img?.code === code
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={img.url} alt={`QR Code Pix de ${formatMoney(amount)}`} className="mx-auto size-52" />
        : <div className="mx-auto size-52 animate-pulse rounded bg-stone-200" />}
      <p className="font-medium">Pix de {formatMoney(amount)}</p>
      <button type="button" className="btn-secondary w-full" onClick={() => navigator.clipboard.writeText(code).then(() => setCopied(code))}>
        {copied === code ? <><Check size={16} /> Copiado</> : <><Copy size={16} /> Copiar código</>}
      </button>
      <p className="text-xs text-stone-500">Confira o recebimento no app do banco antes de finalizar.</p>
    </div>
  );
}
