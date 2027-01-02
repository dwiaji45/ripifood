import { useEffect, useRef, useState } from "react";
import { formatIdr, type MenuProduct } from "../lib/whatsapp-checkout";
import { cleanVariant, getUnitPrice, getVariantExtra } from "../lib/pricing";

function useModal(open: boolean) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (open) ref.current?.showModal();
  }, [open]);
  return ref;
}

export function ZoomDialog({ item, onClose }: { item: MenuProduct | null; onClose: () => void }) {
  const ref = useModal(Boolean(item));
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={() => ref.current?.close()}
      aria-label={item ? `Gambar ${item.name}` : undefined}
      className="m-auto p-0 w-[min(94vw,900px)] max-w-none max-h-[94dvh] bg-transparent backdrop:bg-black/85"
    >
      {item && (
        <figure className="flex flex-col items-center gap-3">
          <button type="button" autoFocus aria-label="Tutup" className="self-end w-11 h-11 rounded-full bg-white text-ink text-2xl leading-none">
            ×
          </button>
          <img src={item.imageUrl} alt={item.name} onClick={(e) => e.stopPropagation()} className="w-full h-auto max-h-[75dvh] object-contain rounded-2xl" />
          <figcaption className="text-white text-sm font-semibold text-center">{item.name}</figcaption>
        </figure>
      )}
    </dialog>
  );
}

const pill = (on: boolean) => `text-xs px-3 py-2.5 rounded-full border transition ${on ? "chip-on" : "chip-off"}`;

export function OptionDialog({ item, onClose, onAdd }: {
  item: MenuProduct | null;
  onClose: () => void;
  onAdd: (variant: string, addons: string[]) => void;
}) {
  const ref = useModal(Boolean(item));
  const [variant, setVariant] = useState("");
  const [addons, setAddons] = useState<string[]>([]);
  useEffect(() => {
    setVariant(item?.variants[0] || "Standard");
    setAddons([]);
  }, [item]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && ref.current?.close()}
      aria-labelledby="option-title"
      className="m-auto mb-0 sm:mb-auto p-0 w-full max-w-full sm:max-w-md max-h-[85dvh] rounded-t-3xl sm:rounded-3xl bg-white text-ink backdrop:bg-black/60"
    >
      {item && (
        <div className="flex flex-col max-h-[85dvh]">
          <div className="flex items-start justify-between gap-3 p-4 border-b border-line">
            <div>
              <h2 id="option-title" className="font-bold text-lg">{item.name}</h2>
              <p className="text-xs text-ink-soft mt-1">{item.description}</p>
            </div>
            <button type="button" aria-label="Tutup" onClick={() => ref.current?.close()} className="shrink-0 w-10 h-10 rounded-full border border-line text-xl leading-none">
              ×
            </button>
          </div>
          <div className="p-4 space-y-4 overflow-y-auto">
            {item.variants.length > 0 && (
              <fieldset>
                <legend className="text-xs font-semibold mb-2">Pilihan</legend>
                <div className="flex flex-wrap gap-2">
                  {item.variants.map((v) => {
                    const extra = getVariantExtra(item, v);
                    return (
                      <button key={v} type="button" aria-pressed={variant === v} onClick={() => setVariant(v)} className={pill(variant === v)}>
                        {cleanVariant(v)}
                        {extra > 0 ? ` (+${formatIdr(extra)})` : ""}
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            )}
            {item.addons.length > 0 && (
              <fieldset>
                <legend className="text-xs font-semibold mb-2">Topping (boleh lebih dari satu)</legend>
                <div className="flex flex-wrap gap-2">
                  {item.addons.map((a) => {
                    const on = addons.includes(a.name);
                    return (
                      <button key={a.name} type="button" aria-pressed={on} className={pill(on)}
                        onClick={() => setAddons(on ? addons.filter((x) => x !== a.name) : [...addons, a.name])}>
                        + {a.name} ({formatIdr(a.priceIdr)})
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            )}
          </div>
          <div className="p-4 border-t border-line">
            <button type="button" className="btn-primary w-full py-3" onClick={() => { onAdd(variant, addons); ref.current?.close(); }}>
              Tambah • {formatIdr(getUnitPrice(item, variant, addons))}
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}
