import { useEffect, useRef } from 'react';
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Activity, AlertCircle, CircleCheck, CircleHelp, Info, X } from 'lucide-react';
import { domAnimation, LazyMotion, m, useReducedMotion } from 'framer-motion';
import { create } from 'zustand';
import type { Conflict, Mode } from '../types';
import { modeLabels } from '../utils/format';

export function Button({ children, variant = 'secondary', className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'quiet' | 'danger' }) {
  return <button type="button" className={`button button--${variant} ${className}`} {...props}>{children}</button>;
}

export function Panel({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`panel ${className}`}>{children}</section>;
}

export function Heading({ title, children, actions }: { title: string; children?: ReactNode; actions?: ReactNode }) {
  return <div className="page-heading"><div><h1>{title}</h1>{children && <p>{children}</p>}</div>{actions && <div className="heading-actions">{actions}</div>}</div>;
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="field"><span>{label}</span>{children}</label>;
}

export function InfoTip({ children }: { children: string }) {
  return <span className="tip" tabIndex={0} aria-label={children} title={children}><CircleHelp size={14} aria-hidden="true" /><span className="tip-text" role="tooltip">{children}</span></span>;
}

export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return <div className="empty"><Activity size={22} aria-hidden="true" /><strong>{title}</strong>{children && <p>{children}</p>}{action}</div>;
}

export function ErrorNotice({ error, retry }: { error: string; retry?: () => void }) {
  return <div className="error" role="alert"><AlertCircle size={18} aria-hidden="true" /><span>{error}</span>{retry && <Button onClick={retry}>Thử lại</Button>}</div>;
}

export function Skeleton({ tall = false }: { tall?: boolean }) {
  return <div aria-label="Đang tải" role="status" className={`skeleton ${tall ? 'skeleton--tall' : ''}`}><span className="sr-only">Đang tải dữ liệu</span></div>;
}

export function ModeSwitch({ mode, onChange }: { mode: Mode; onChange: (mode: Mode) => void }) {
  return <div className="segmented" role="group" aria-label="Chế độ chơi">{(['manager', 'manual'] as const).map((option) =>
    <button key={option} type="button" aria-pressed={mode === option} onClick={() => onChange(option)}>{modeLabels[option]}</button>)}</div>;
}

export function Warnings({ items }: { items: Conflict[] }) {
  if (!items.length) return <p className="status-line"><CircleCheck size={18} /> Chưa phát hiện xung đột theo các quy tắc hiện tại.</p>;
  return <ul className="warning-list">{items.map((warning) => <li key={warning.code} className={`warning warning--${warning.severity}`}>
    {warning.severity === 'info' ? <Info size={17} aria-hidden="true" /> : <AlertCircle size={17} aria-hidden="true" />}
    <div><strong>{warning.title}</strong><p>{warning.cause} {warning.remedy}</p></div></li>)}</ul>;
}

export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const dialog = ref.current; dialog?.showModal(); return () => { dialog?.close(); }; }, []);
  return <dialog ref={ref} className="dialog" aria-label={title} onCancel={(event) => { event.preventDefault(); onClose(); }}>
    <div className="dialog-head"><h2>{title}</h2><Button className="icon-button" onClick={onClose} aria-label="Đóng"><X size={19} /></Button></div>{children}</dialog>;
}

interface Notices { toast: { text: string; kind: 'info' | 'error' } | null; trigger: (text: string, kind?: 'info' | 'error') => void }
let timer: ReturnType<typeof setTimeout> | undefined;
export const useNotices = create<Notices>((set) => ({ toast: null, trigger: (text, kind = 'info') => {
  clearTimeout(timer);
  set({ toast: { text, kind } });
  timer = setTimeout(() => set({ toast: null }), 3800);
} }));

export function Toast() {
  const toast = useNotices((state) => state.toast);
  const reduced = useReducedMotion();
  return <div className="toast-region" aria-live="polite">{toast && <LazyMotion features={domAnimation}><m.div className={`toast toast--${toast.kind}`} initial={reduced ? false : { opacity: 0, y: -6 }}
    animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.16 }}>
    {toast.kind === 'error' ? <AlertCircle size={18} /> : <CircleCheck size={18} />}{toast.text}</m.div></LazyMotion>}</div>;
}
