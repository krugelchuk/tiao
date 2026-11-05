import { copy } from "../../i18n/ru";
export { Input, Select, RangeSlider, Card } from "./Controls";
import {
  useEffect,
  useRef,
  type ButtonHTMLAttributes,
  type ReactNode,
} from "react";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  SearchX,
  Star,
  X,
} from "lucide-react";
import { ru } from "../../i18n/ru";
import type { BookingStatus } from "../../types";
import { useToast } from "../../store";
import { initials } from "../../lib/format";
export function Button({
  children,
  className = "",
  variant = "primary",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost";
}) {
  return (
    <button className={`btn btn-${variant} ${className}`} {...props}>
      {children}
    </button>
  );
}
export function Badge({
  status,
  children,
}: {
  status?: BookingStatus;
  children?: ReactNode;
}) {
  return (
    <span
      className={`badge ${status === "confirmed" || status === "completed" ? "mint" : status === "cancelled" || status === "no_show" ? "red" : "blue"}`}
    >
      {children || (status ? ru.status[status] : "")}
    </span>
  );
}
export function Avatar({ name }: { name: string }) {
  return <span className="avatar">{initials(name)}</span>;
}
export function Rating({ rating, count }: { rating: number; count?: number }) {
  return (
    <span className="rating">
      <Star size={13} fill="currentColor" /> <b>{rating.toFixed(1)}</b>
      {count && (
        <span>
          ({count}
          {copy.index_41}
        </span>
      )}
    </span>
  );
}
export function Skeleton() {
  return (
    <div className="grid-cards" aria-label={ru.common.loading}>
      {[1, 2, 3].map((i) => (
        <div className="skeleton-card" key={i}>
          <div className="skeleton h-48" />
          <div className="skeleton h-5 m-5" />
          <div className="skeleton h-4 m-5 w-1/2" />
        </div>
      ))}
    </div>
  );
}
export function EmptyState({
  title = copy.index_42,
  text = copy.index_43,
  children,
}: {
  title?: string;
  text?: string;
  children?: ReactNode;
}) {
  return (
    <div className="empty">
      <SearchX size={36} />
      <h3>{title}</h3>
      <p>{text}</p>
      {children}
    </div>
  );
}
export function ErrorState({
  error,
  retry,
}: {
  error: string;
  retry: () => void;
}) {
  return (
    <div className="empty" role="alert">
      <h3>{ru.common.error}</h3>
      <p>{error}</p>
      <Button onClick={retry}>{ru.common.retry}</Button>
    </div>
  );
}
export function Modal({
  title,
  children,
  onClose,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    ref.current?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeRef.current();
      if (e.key === "Tab") {
        const items = ref.current?.querySelectorAll<HTMLElement>(
          'button:not(:disabled),input,select,textarea,a[href],[tabindex="0"]',
        );
        if (!items?.length) return;
        const first = items[0],
          last = items[items.length - 1];
        if (
          e.shiftKey &&
          (document.activeElement === first ||
            document.activeElement === ref.current)
        ) {
          e.preventDefault();
          last.focus();
        } else if (
          !e.shiftKey &&
          (document.activeElement === last ||
            document.activeElement === ref.current)
        ) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", key);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", key);
      previous?.focus();
    };
  }, []);
  return (
    <div
      className="modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={ref}
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
        tabIndex={-1}
      >
        <div className="section-heading">
          <h2 id="modal-title">{title}</h2>
          <button
            className="icon-btn"
            aria-label={ru.common.close}
            onClick={onClose}
          >
            <X />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
export function Drawer(props: {
  title: string;
  children: ReactNode;
  onClose: () => void;
}) {
  return (
    <div className="drawer">
      <Modal {...props} />
    </div>
  );
}
export function Tabs({
  items,
  value,
  onChange,
}: {
  items: string[];
  value: number;
  onChange: (index: number) => void;
}) {
  return (
    <div className="tabs" role="tablist">
      {items.map((item, i) => (
        <button
          role="tab"
          aria-selected={i === value}
          className={i === value ? "active" : ""}
          onClick={() => onChange(i)}
          key={item}
        >
          {item}
        </button>
      ))}
    </div>
  );
}
export function Stepper({ steps, step }: { steps: string[]; step: number }) {
  return (
    <ol className="stepper">
      {steps.map((label, i) => (
        <li
          key={label}
          className={i <= step ? "active" : ""}
          aria-current={i === step ? "step" : undefined}
        >
          <span>{i < step ? <Check size={15} /> : i + 1}</span>
          <small>{label}</small>
        </li>
      ))}
    </ol>
  );
}
export function Toast() {
  const { message, clear } = useToast();
  return message ? (
    <div className="toast" role="status">
      <CheckCircle2 size={20} />
      {message}
      <button onClick={clear} aria-label={ru.common.close}>
        <X size={18} />
      </button>
    </div>
  ) : null;
}
export function SectionHeading({
  eyebrow,
  title,
  text,
  children,
}: {
  eyebrow?: string;
  title: string;
  text?: string;
  children?: ReactNode;
}) {
  return (
    <div className="section-heading">
      <div>
        {eyebrow && <div className="eyebrow">{eyebrow}</div>}
        <h2>{title}</h2>
        {text && <p className="muted mt-2">{text}</p>}
      </div>
      {children}
    </div>
  );
}
export function TextLink({ children }: { children: ReactNode }) {
  return (
    <span className="text-link">
      {children}
      <ArrowRight size={17} />
    </span>
  );
}
