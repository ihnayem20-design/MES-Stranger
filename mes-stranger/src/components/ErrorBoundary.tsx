import { Component, type ErrorInfo, type ReactNode } from 'react';
import { RefreshCw, ShieldAlert } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    let readable = 'An unexpected issue interrupted the interface.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string };
      if (parsed.error) {
        if (parsed.error.toLowerCase().includes('quota')) {
          readable = 'Daily database quota has been reached. Please try again tomorrow after midnight Pacific.';
        } else if (parsed.error.toLowerCase().includes('permission')) {
          readable = 'Access to that conversation was declined for safety or authentication reasons.';
        }
      }
    } catch {
      if (error.message) readable = error.message;
    }
    return { hasError: true, message: readable };
  }

  public componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('MES Stranger ErrorBoundary:', error, info);
  }

  public render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="min-h-dvh flex items-center justify-center p-6 bg-[var(--vk-bg)] text-[var(--vk-text)]">
          <div className="max-w-md w-full rounded-2xl border border-[var(--vk-border)] bg-[var(--vk-card)] p-8 text-center">
            <div className="mx-auto mb-5 flex h-12 w-12 items-center justify-center rounded-full bg-[var(--vk-accent-soft)] text-[var(--vk-primary)]">
              <ShieldAlert className="h-6 w-6" />
            </div>
            <h1 className="font-display text-xl font-semibold tracking-tight">
              Something went quiet
            </h1>
            <p className="mt-2 text-sm text-[var(--vk-muted)] leading-relaxed">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.assign('/')}
              className="mt-6 inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--vk-primary)] px-5 py-2.5 text-sm font-semibold text-[#06101C] transition-transform hover:scale-[1.02] active:scale-[0.98]"
            >
              <RefreshCw className="h-4 w-4" />
              Return to Home
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
