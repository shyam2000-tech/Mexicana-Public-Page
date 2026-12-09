import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Button } from './Button';
import { PageContainer } from './PageContainer';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[MEXICANA] Unhandled UI error:', error.message, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-dvh items-center bg-[#101010] text-[#F5F3EC]">
          <PageContainer>
            <div className="mx-auto max-w-lg rounded-md border border-[#292929] bg-[#181818] p-6 sm:p-8">
              <p className="font-mono text-xs text-[#E64C36]">MEXICANA</p>
              <h1 className="mt-2 font-display text-2xl font-bold text-[#F5F3EC]">
                Something went wrong
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-[#A3A3A3]">
                We ran into an unexpected issue loading this view. Try refreshing the page.
              </p>
              <div className="mt-6">
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={() => window.location.reload()}
                >
                  Reload Page
                </Button>
              </div>
            </div>
          </PageContainer>
        </div>
      );
    }

    return this.props.children;
  }
}
