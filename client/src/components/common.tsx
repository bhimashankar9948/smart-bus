import { Component, createContext, ErrorInfo, ReactNode, useCallback, useContext, useState } from 'react';
import { SOURCE_LABEL } from '../services/api';

export class ErrorBoundary extends Component<{ children: ReactNode; label?: string }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(e: Error, info: ErrorInfo) {
    console.error('UI error:', e.message, info.componentStack);
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
        {this.props.label ?? 'This section'} hit an error.{' '}
        <button className="underline" onClick={() => this.setState({ failed: false })}>Try again</button>
      </div>
    );
  }
}

export function SourceTag({ source }: { source: string }) {
  return (
    <span className="ml-1 rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-700" title="Where this number comes from">
      {SOURCE_LABEL[source] ?? source}
    </span>
  );
}

export function Card({ title, children, right }: { title: string; children: ReactNode; right?: ReactNode }) {
  return (
    <section className="fade-in rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition-shadow hover:shadow-md">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">{title}</h2>
        {right}
      </div>
      {children}
    </section>
  );
}

export function Gauge({ pct, label }: { pct: number; label: string }) {
  const color = pct >= 85 ? 'bg-red-500' : pct >= 65 ? 'bg-amber-500' : 'bg-emerald-500';
  return (
    <div>
      <div className="flex justify-between text-xs text-slate-600"><span>{label}</span><span>{pct}%</span></div>
      <div className="mt-1 h-2 overflow-hidden rounded bg-slate-200" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
        <div className={`h-full transition-all duration-700 ${color}`} style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
      </div>
    </div>
  );
}

export const fmtEta = (sec: number) => (sec < 60 ? 'under 1 min' : `${Math.round(sec / 60)} min`);

export function errText(e: unknown): string {
  return e instanceof Error ? e.message : 'Something went wrong';
}

/* ---------- Toast messages ---------- */
type ToastKind = 'ok' | 'error';
interface ToastItem { id: number; text: string; kind: ToastKind }
const ToastCtx = createContext<(text: string, kind?: ToastKind) => void>(() => {});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [list, setList] = useState<ToastItem[]>([]);
  const push = useCallback((text: string, kind: ToastKind = 'ok') => {
    const id = Date.now() + Math.random();
    setList((l) => [...l.slice(-3), { id, text, kind }]);
    setTimeout(() => setList((l) => l.filter((t) => t.id !== id)), 4500);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="fixed bottom-4 right-4 z-[2000] flex max-w-[90vw] flex-col gap-2" aria-live="polite">
        {list.map((t) => (
          <div key={t.id} className={`fade-in rounded-lg px-4 py-2 text-sm text-white shadow-lg ${t.kind === 'error' ? 'bg-red-600' : 'bg-slate-800'}`}>{t.text}</div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

export const useToast = () => useContext(ToastCtx);
