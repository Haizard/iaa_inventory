import { Sparkle } from '@phosphor-icons/react';
import AssistantPanel from './AssistantPanel';

/**
 * Bottom-right "Ask AI" launcher for the storefront. Opens the chat in a
 * floating panel instead of navigating to a separate assistant page.
 */
export default function AssistantWidget({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={() => onOpenChange(true)}
          aria-label="Open the Midrock AI assistant"
          className="fixed bottom-5 right-5 z-50 inline-flex items-center gap-2 rounded-full border border-emerald-400/40 bg-emerald-500 px-4 py-3 text-sm font-semibold text-white shadow-xl shadow-emerald-950/50 transition-all hover:-translate-y-0.5 hover:bg-emerald-400"
        >
          <Sparkle size={17} weight="fill" />
          Ask AI
        </button>
      )}

      {open && (
        <div
          role="dialog"
          aria-label="Midrock AI assistant"
          className="fixed inset-x-3 bottom-3 z-50 sm:inset-x-auto sm:bottom-5 sm:right-5 sm:w-[400px]"
        >
          <AssistantPanel
            onClose={() => onOpenChange(false)}
            className="h-[min(78vh,600px)] shadow-2xl shadow-black/60"
          />
        </div>
      )}
    </>
  );
}
