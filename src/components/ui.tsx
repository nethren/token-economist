import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { ICON_PATHS, type IconName } from "./iconPaths";

/** One line icon (Phosphor, regular weight). Decorative unless labelled. */
export function Icon({ name, label }: { name: IconName; label?: string }) {
  return (
    <svg
      className="ico"
      viewBox="0 0 256 256"
      fill="currentColor"
      aria-hidden={label ? undefined : true}
      role={label ? "img" : undefined}
      aria-label={label}
    >
      {ICON_PATHS[name].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}

function usePrefersReducedMotion() {
  const [reduce, setReduce] = useState(
    () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const on = () => setReduce(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return reduce;
}

/**
 * A popover anchored to the element that opened it, scaling in from that
 * element (never from the centre of the screen). Closes on Escape, on a
 * pointer press outside, and on scroll. Rendered into <body> so no card's
 * overflow can clip it.
 */
export function Popover({
  anchor,
  onClose,
  children,
  label,
  width = 300,
}: {
  anchor: HTMLElement | null;
  onClose: () => void;
  children: ReactNode;
  label: string;
  width?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top?: number; bottom?: number; origin: string } | null>(null);

  useLayoutEffect(() => {
    if (!anchor) return;
    const r = anchor.getBoundingClientRect();
    const w = Math.min(width, window.innerWidth - 24);
    const left = Math.max(12, Math.min(r.left + r.width / 2 - w / 2, window.innerWidth - w - 12));
    const below = r.bottom + 220 < window.innerHeight || r.top < 240;
    setPos({
      left,
      top: below ? r.bottom + 8 : undefined,
      bottom: below ? undefined : window.innerHeight - r.top + 8,
      origin: `${Math.round(r.left + r.width / 2 - left)}px ${below ? "0" : "100%"}`,
    });
  }, [anchor, width]);

  useEffect(() => {
    if (!anchor) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
        anchor.focus();
      }
    };
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (ref.current?.contains(t) || anchor.contains(t)) return;
      onClose();
    };
    const onScroll = (e: Event) => {
      if (ref.current?.contains(e.target as Node)) return;
      onClose();
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    window.addEventListener("scroll", onScroll, { passive: true, capture: true });
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
      window.removeEventListener("scroll", onScroll, { capture: true });
    };
  }, [anchor, onClose]);

  if (!anchor || !pos) return null;
  return createPortal(
    <div
      ref={ref}
      className="pop"
      role="dialog"
      aria-label={label}
      style={{
        left: pos.left,
        top: pos.top,
        bottom: pos.bottom,
        width: Math.min(width, window.innerWidth - 24),
        transformOrigin: pos.origin,
      }}
    >
      {children}
    </div>,
    document.body,
  );
}

/** A button that opens a short explanation in a popover. */
export function Tip({
  title,
  children,
  className = "chip",
  icon,
  label,
}: {
  title: string;
  children: ReactNode;
  className?: string;
  icon?: IconName;
  label: ReactNode;
}) {
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null);
  return (
    <>
      <button
        type="button"
        className={className}
        aria-expanded={anchor !== null}
        onClick={(e) => setAnchor(anchor ? null : e.currentTarget)}
      >
        {icon && <Icon name={icon} />}
        {label}
      </button>
      {anchor && (
        <Popover anchor={anchor} label={title} onClose={() => setAnchor(null)}>
          <b className="pop-title">{title}</b>
          <div className="pop-body">{children}</div>
        </Popover>
      )}
    </>
  );
}

/**
 * The one expand pattern: height on a spring when opening, a quicker ease out
 * when closing, and the content fading with it so text never pops in.
 * Closed content is inert, so it can't take focus.
 */
export function Expand({ open, children, id }: { open: boolean; children: ReactNode; id?: string }) {
  return (
    <div className={open ? "xp open" : "xp"} id={id} inert={!open}>
      <div>{children}</div>
    </div>
  );
}

/** Segmented control whose selection is a thumb that slides between options. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
  className = "",
}: {
  options: { value: T; label: ReactNode; title?: string }[];
  value: T | null;
  onChange: (v: T) => void;
  label: string;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const thumb = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    const th = thumb.current;
    if (!el || !th) return;
    const place = () => {
      const b = el.querySelector<HTMLButtonElement>('button[aria-pressed="true"]');
      if (!b) {
        th.style.opacity = "0";
        return;
      }
      th.style.opacity = "1";
      th.style.width = `${b.offsetWidth}px`;
      th.style.transform = `translateX(${b.offsetLeft - 3}px)`;
    };
    place();
    const ro = new ResizeObserver(place);
    ro.observe(el);
    document.fonts?.ready.then(place);
    return () => ro.disconnect();
  }, [value, options.length]);

  return (
    <div className={`segc ${className}`} role="group" aria-label={label} ref={ref}>
      <span className="segc-thumb" ref={thumb} aria-hidden="true" />
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          title={o.title}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** A landing with a slight overshoot. Browsers without linear() easing (it
 *  throws inside element.animate there) get a cubic curve with the same feel. */
const REEL_EASE =
  typeof CSS !== "undefined" && CSS.supports?.("transition-timing-function", "linear(0, 1)")
    ? "linear(0, .1 4%, .43 10%, .85 18%, 1.05 26%, 1.08 32%, 1.02 42%, .995 55%, 1)"
    : "cubic-bezier(.34, 1.4, .64, 1)";
/** A collapsed space would give its reel no width. */
const nb = (c: string) => (c === " " ? " " : c);

/**
 * Text that changes like a slot machine: every character that differs rolls
 * on its own reel, staggered left to right, up when the new value is larger
 * and down when it is smaller, landing with a slight overshoot. Characters
 * that stay the same hold still. Reduced motion swaps the text.
 *
 * The DOM inside is managed here, not by React, so the reels can run without
 * React re-rendering under them. While a value rolls, assistive tech and
 * copy-paste see only the new characters (the rolling strips are hidden from
 * both); afterwards the element holds the plain text again.
 */
export function Reel({ text, dir }: { text: string; dir: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const shown = useRef<string | null>(null);
  const timer = useRef(0);
  const reduce = usePrefersReducedMotion();

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const prev = shown.current;
    shown.current = text;
    window.clearTimeout(timer.current);
    if (prev === null || prev === text || reduce || dir === 0) {
      el.textContent = text;
      return;
    }
    const n = Math.max(prev.length, text.length);
    const a = prev.padEnd(n);
    const b = text.padEnd(n);
    const measure = (c: string) => {
      const m = document.createElement("span");
      m.style.cssText = "position:absolute;visibility:hidden;white-space:pre";
      m.textContent = nb(c);
      el.append(m);
      const w = m.getBoundingClientRect().width;
      m.remove();
      return w;
    };
    const widths = [...Array(n)].map((_, i) => [measure(a[i]), measure(b[i])]);
    el.textContent = "";
    for (let i = 0; i < n; i++) {
      const reel = document.createElement("span");
      reel.className = "reel";
      const ph = document.createElement("span");
      ph.className = "reel-ph";
      ph.textContent = nb(b[i]);
      const strip = document.createElement("span");
      strip.className = "reel-strip";
      strip.setAttribute("aria-hidden", "true");
      const top = document.createElement("span");
      const bottom = document.createElement("span");
      top.textContent = nb(dir > 0 ? a[i] : b[i]);
      bottom.textContent = nb(dir > 0 ? b[i] : a[i]);
      strip.append(top, bottom);
      reel.append(ph, strip);
      el.append(reel);
      const [wOld, wNew] = widths[i];
      const delay = i * 34;
      if (a[i] === b[i]) {
        reel.style.width = `${wNew}px`;
        strip.style.transform = dir > 0 ? "translateY(-50%)" : "none";
        continue;
      }
      reel.animate([{ width: `${wOld}px` }, { width: `${wNew}px` }], {
        duration: 460,
        delay,
        easing: "cubic-bezier(.23,1,.32,1)",
        fill: "both",
      });
      strip.animate(
        dir > 0
          ? [{ transform: "translateY(0)" }, { transform: "translateY(-50%)" }]
          : [{ transform: "translateY(-50%)" }, { transform: "translateY(0)" }],
        { duration: 680, delay, easing: REEL_EASE, fill: "both" },
      );
    }
    timer.current = window.setTimeout(() => {
      if (ref.current) ref.current.textContent = text;
    }, 680 + n * 34 + 60);
  }, [text, dir, reduce]);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  return (
    <span className="reel-host" ref={ref} />
  );
}
