// A row of filters with their counts; the picked one is filled. Used for the guest list and the invites.
export function FilterChips<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { value: T; label: string; n?: number }[] }) {
  return (
    <div className="chips" role="group" aria-label="Filter">
      {options.map((o) => (
        <button key={o.value} type="button" className="chip" aria-pressed={o.value === value} onClick={() => onChange(o.value)}>
          {o.label}{o.n !== undefined && <b> {o.n}</b>}
        </button>
      ))}
    </div>
  );
}
