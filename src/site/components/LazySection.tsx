import { Component, Suspense, type ReactNode } from 'react';

interface LazySectionProps {
  children: ReactNode;
  fallback?: ReactNode;
}

export class LazySection extends Component<LazySectionProps, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override render() {
    return this.state.failed ? null : (
      <Suspense fallback={this.props.fallback ?? null}>{this.props.children}</Suspense>
    );
  }
}
