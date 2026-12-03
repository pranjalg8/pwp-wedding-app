// The couple's names, the only place the script face is used.
export function Names({ large }: { large?: boolean }) {
  return (
    <span className="names" data-large={large || undefined}>
      Pranjal &amp; Paridhi
    </span>
  );
}
