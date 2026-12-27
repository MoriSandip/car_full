import React, { type ReactNode } from "react";

type AppErrorBoundaryProps = {
  children: ReactNode;
};

type AppErrorBoundaryState = {
  hasError: boolean;
};

export class AppErrorBoundary extends React.Component<
  AppErrorBoundaryProps,
  AppErrorBoundaryState
> {
  state: AppErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): AppErrorBoundaryState {
    return { hasError: true };
  }

  private reload = () => {
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return <ErrorFallback onRetry={this.reload} />;
    }

    return this.props.children;
  }
}

function ErrorFallback({ onRetry }: { onRetry: () => void }) {
  return (
    <main
      role="alert"
      className="flex min-h-screen items-center justify-center bg-slate-50 px-6 text-center"
    >
      <div className="max-w-md">
        <h1 className="text-2xl font-bold text-slate-900">
          This page couldn't be displayed
        </h1>
        <p className="mt-3 text-sm text-slate-600">
          Something went wrong while loading this page. Please try again.
        </p>
        <button
          type="button"
          onClick={onRetry}
          className="mt-6 rounded-md bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-700 focus:outline-none focus:ring-2 focus:ring-slate-500 focus:ring-offset-2"
        >
          Reload page
        </button>
      </div>
    </main>
  );
}

export function RouteErrorFallback() {
  return <ErrorFallback onRetry={() => window.location.reload()} />;
}
