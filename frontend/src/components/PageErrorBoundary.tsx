import { Component, type ReactNode } from "react"

interface Props {
  /** The current path. Going to another page clears the error. */
  path: string
  children: ReactNode
}

interface State {
  failed: boolean
  path: string
}

/**
 * Shown when a page can't be displayed: most often its code didn't download
 * (offline, or a second failure after lib/staleBuild.ts has reloaded once).
 * Without a boundary React removes everything and leaves a blank screen.
 *
 * No GenXQR name or logo: scan pages on customers' own domains can end up here.
 */
export class PageErrorBoundary extends Component<Props, State> {
  state: State = { failed: false, path: this.props.path }

  static getDerivedStateFromError(): Partial<State> {
    return { failed: true }
  }

  static getDerivedStateFromProps(props: Props, state: State): Partial<State> | null {
    return props.path === state.path ? null : { failed: false, path: props.path }
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div role="alert" className="flex min-h-screen flex-col items-center justify-center bg-paper px-6 text-center">
        <h1 className="font-display text-2xl font-bold text-ink">This page didn't load</h1>
        <p className="mt-2 max-w-sm text-ink-soft">Check your internet connection, then try again.</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="mt-6 rounded-full bg-accent px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-accent-ink"
        >
          Try again
        </button>
      </div>
    )
  }
}
