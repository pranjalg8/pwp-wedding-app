// A small status dot. Always sits next to words, so colour is never the only cue.
export function Dot({ color }: { color: string }) {
  return <span className="dot" style={{ background: `var(--mantine-color-${color}-6)` }} aria-hidden />;
}
