import { useEffect, useRef, useState } from 'react';
import { Camera, Keyboard, X } from '@phosphor-icons/react';

type Props = {
  onDetected: (code: string) => void;
  onClose: () => void;
  /** Keep the camera open so several products can be scanned in a row (POS). */
  continuous?: boolean;
  title?: string;
};

/**
 * Camera barcode scanner shared by the staff POS and the public lookup page.
 * The decoder is loaded on demand so it never bloats the initial bundle.
 */
export default function BarcodeScanner({ onDetected, onClose, continuous = false, title }: Props) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const controlsRef = useRef<{ stop: () => void } | null>(null);
  const lastScanRef = useRef({ code: '', at: 0 });
  const detectedRef = useRef(onDetected);
  const closeRef = useRef(onClose);
  const [status, setStatus] = useState('Starting camera…');
  const [manual, setManual] = useState('');

  detectedRef.current = onDetected;
  closeRef.current = onClose;

  useEffect(() => {
    let active = true;

    async function startCamera() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setStatus('Camera scanning is not supported by this browser. Use manual entry below.');
        return;
      }

      try {
        const { BrowserMultiFormatReader, BarcodeFormat } = await import('@zxing/browser');
        if (!active || !videoRef.current) return;

        const reader = new BrowserMultiFormatReader();
        reader.possibleFormats = [
          BarcodeFormat.EAN_13,
          BarcodeFormat.EAN_8,
          BarcodeFormat.UPC_A,
          BarcodeFormat.UPC_E,
          BarcodeFormat.CODE_128,
          BarcodeFormat.CODE_39,
          BarcodeFormat.QR_CODE,
        ];

        const controls = await reader.decodeFromVideoDevice(
          undefined,
          videoRef.current,
          (result, _error, scannerControls) => {
            if (!active || !result) return;
            const code = result.getText().trim();
            if (!code) return;

            const now = Date.now();
            if (code === lastScanRef.current.code && now - lastScanRef.current.at < 1500) return;
            lastScanRef.current = { code, at: now };
            setStatus(`Scanned ${code}`);
            detectedRef.current(code);
            if (!continuous) {
              scannerControls.stop();
              closeRef.current();
            }
          }
        );

        if (!active) {
          controls.stop();
          return;
        }
        controlsRef.current = controls;
        setStatus('Point the camera at a barcode');
      } catch {
        if (active) {
          setStatus('Camera unavailable — check permission or enter the code manually.');
        }
      }
    }

    void startCamera();

    return () => {
      active = false;
      controlsRef.current?.stop();
    };
  }, [continuous]);

  const submitManual = (value: string) => {
    const code = value.trim();
    if (!code) return;
    detectedRef.current(code);
    if (!continuous) onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      onClick={onClose}
      role="presentation"
    >
      <div
        className="w-full max-w-md overflow-hidden rounded-2xl border border-white/12 bg-[#0b1020] text-white shadow-2xl"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={title || 'Scan barcode'}
      >
        <div
          className="flex items-center justify-between px-5 py-4"
          style={{ borderBottom: '1px solid rgba(255,255,255,0.09)', background: 'linear-gradient(135deg,rgba(59,130,246,0.22),rgba(99,102,241,0.16))' }}
        >
          <span className="flex items-center gap-2 text-sm font-bold">
            <Camera className="h-4 w-4 text-blue-300" /> {title || 'Scan barcode'}
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close scanner"
            className="flex h-7 w-7 items-center justify-center rounded-lg text-white/50 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5">
          <div className="relative overflow-hidden rounded-xl bg-black/60" style={{ aspectRatio: '4 / 3' }}>
            <video ref={videoRef} className="h-full w-full object-cover" playsInline muted autoPlay />
            <div className="pointer-events-none absolute inset-x-8 inset-y-10 rounded-lg border-2 border-blue-400/60" />
            <div className="pointer-events-none absolute inset-x-8 top-1/2 h-px bg-rose-400/80 shadow-[0_0_12px_2px_rgba(251,113,133,0.6)]" />
          </div>
          <p className="mt-3 text-center text-xs text-white/50">{status}</p>

          <div className="my-4 flex items-center gap-3 text-[10px] uppercase tracking-[0.16em] text-white/25">
            <span className="h-px flex-1 bg-white/10" /> or type the code <span className="h-px flex-1 bg-white/10" />
          </div>

          <form
            onSubmit={(event) => {
              event.preventDefault();
              submitManual(manual);
            }}
            className="flex gap-2"
          >
            <div className="relative flex-1">
              <Keyboard className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/30" />
              <input
                value={manual}
                onChange={(event) => setManual(event.target.value)}
                placeholder="Barcode or SKU"
                autoFocus
                className="h-10 w-full rounded-xl border border-white/10 bg-white/6 pl-9 pr-3 text-sm text-white outline-none placeholder:text-white/25 focus:border-blue-400/60"
              />
            </div>
            <button
              type="submit"
              className="h-10 rounded-xl bg-blue-600 px-4 text-sm font-semibold text-white hover:bg-blue-500"
            >
              Look up
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
