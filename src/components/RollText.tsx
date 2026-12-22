/** A mark that rolls in digit by digit, like a stadium scoreboard. Pure CSS, so "1:52.30" works as well as "10.72". */
export function RollText({ text, className = "" }: { text: string; className?: string }) {
  return (
    <span className={className}>
      <span className="roll" aria-hidden>
        {[...text].map((c, i) => <span key={i} className="roll-box"><span style={{ "--i": i } as React.CSSProperties}>{c}</span></span>)}
      </span>
      <span className="sr-only">{text}</span>
    </span>
  );
}
