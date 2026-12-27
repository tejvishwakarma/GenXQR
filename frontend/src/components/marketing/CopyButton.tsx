import { useEffect, useRef, useState } from "react"
import { Check, Copy } from "lucide-react"
import { copyText } from "@/lib/clipboard"
import { cn } from "@/lib/utils"

/**
 * Copies `text`. `what` finishes the button's name for screen readers ("Copy
 * the server address"), so several on one page can be told apart. The result is
 * announced from outside the button: a live region inside one isn't reliably read.
 */
export function CopyButton({ text, what, onDark = false, className = "" }: { text: string; what: string; onDark?: boolean; className?: string }) {
  const [result, setResult] = useState<"copied" | "failed" | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])

  const onClick = async () => {
    const ok = await copyText(text)
    clearTimeout(timer.current)
    setResult(ok ? "copied" : "failed")
    timer.current = setTimeout(() => setResult(null), 2000)
  }

  return (
    <span className={cn("inline-flex shrink-0", className)}>
      <button
        type="button"
        onClick={onClick}
        className={cn(
          "inline-flex min-h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50",
          onDark
            ? "border-zinc-700 text-zinc-300 hover:border-zinc-500 hover:text-white"
            : "border-line bg-paper-pure text-ink-soft hover:border-ink/30 hover:text-ink",
        )}
      >
        {result === "copied" ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
        {result === "copied" ? "Copied" : result === "failed" ? "Copy failed" : "Copy"}
        <span className="sr-only"> {what}</span>
      </button>
      <span role="status" className="sr-only">{result === "copied" ? "Copied" : result === "failed" ? "Copy failed" : ""}</span>
    </span>
  )
}
