// The app's signature: the fort wall's battlements, one per week of the year before the wedding, filled as weeks pass.
const WEEKS = 52;

export function Rampart({ days }: { days: number }) {
  const left = Math.min(WEEKS, Math.max(0, Math.ceil(days / 7)));
  const done = WEEKS - left;
  return (
    <svg className="rampart" viewBox={`0 0 ${WEEKS * 10} 14`} preserveAspectRatio="none" role="img" aria-label={`${left} weeks to the wedding`}>
      {Array.from({ length: WEEKS }, (_, i) => (
        <path key={i} data-done={i < done || undefined} d={`M${i * 10} 14V11h2V4q3-5 6 0v7h2v3z`} />
      ))}
    </svg>
  );
}
