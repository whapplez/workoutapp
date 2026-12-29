import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Unhandled app error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-dvh bg-[#F5F1E9] text-[#171615] flex items-center justify-center p-6">
          <div className="w-full max-w-[348px] bg-[#FBF9F4] border border-[#E3DDD2] rounded-2xl p-6 space-y-4">
            <div className="font-mono-num text-[11px] font-semibold uppercase tracking-wider text-[#6E685F]">
              Workout
            </div>
            <h1 className="font-serif-display text-[21px] font-semibold leading-6">
              Something went wrong
            </h1>
            <p className="text-[13px] text-[#6E685F]">
              Your logged sets are saved locally on this device.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full h-11 rounded-full bg-[#171615] text-[#FBF9F4] text-[13.5px] font-semibold cursor-pointer"
            >
              Reload
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
