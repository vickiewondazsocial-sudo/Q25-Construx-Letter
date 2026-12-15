import React from 'react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  onReset?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      let friendlyMessage = this.state.error?.message || 'An unexpected error occurred.';
      try {
        const parsed = JSON.parse(friendlyMessage);
        if (parsed?.error) {
          friendlyMessage = `${parsed.error}${parsed.path ? ` (${parsed.path})` : ''}`;
        }
      } catch {
        // plain error message
      }

      return (
        <div className="min-h-[260px] flex items-center justify-center p-6">
          <div className="max-w-lg w-full border border-red-300 dark:border-red-900/60 bg-white dark:bg-[#141416] p-6 rounded-sm">
            <p className="text-xs uppercase tracking-widest text-red-700 dark:text-red-400 font-semibold">
              Workspace Notice
            </p>
            <h3 className="font-display text-xl font-semibold text-[#181615] dark:text-[#F4F1EA] mt-1">
              Unable to complete operation
            </h3>
            <p className="text-sm text-[#57524C] dark:text-[#A8A29A] mt-2 break-words">
              {friendlyMessage}
            </p>
            <div className="mt-5 flex items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  this.setState({ hasError: false, error: null });
                  this.props.onReset?.();
                }}
                className="px-4 py-2 text-xs font-semibold bg-[#C9A227] text-[#111111] hover:bg-[#D4AF37] transition-colors cursor-pointer"
              >
                Recover Workspace
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-4 py-2 text-xs font-medium border border-[#D8D3C8] dark:border-white/15 text-[#181615] dark:text-[#F4F1EA] hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
              >
                Reload Page
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
