import Image from "next/image";

/**
 * The site's signature: five slanted lanes that sprint into place one after
 * another. With a photo, each lane carries its own slice of it; without one,
 * the lanes are plain colour.
 */
const COUNT = 5, SLANT = 22, GAP = 1.1;
const WIDTH = (100 - SLANT) / (COUNT - 1);
const shape = (i: number) => {
  const left = i * WIDTH, right = left + WIDTH - GAP;
  return `polygon(${left + SLANT}% 0, ${right + SLANT}% 0, ${right}% 100%, ${left}% 100%)`;
};
const COLOURS = ["bg-white/10", "bg-white/20", "bg-white/20 lg:bg-gold", "bg-white/15", "bg-white/10"];

export function Lanes({ photo, className = "" }: { photo?: string; className?: string }) {
  return (
    <div aria-hidden className={`lanes ${className}`}>
      {COLOURS.map((colour, i) => (
        <div key={i} className={`lane ${photo ? "" : colour}`} style={{ clipPath: shape(i), animationDelay: `${0.12 + i * 0.09}s` }}>
          {photo && <Image src={photo} alt="" fill priority sizes="(min-width: 1024px) 60vw, 100vw" className="object-cover object-top" />}
        </div>
      ))}
    </div>
  );
}
