import Image from "next/image";
import fullLogo from "@/assets/brand/logo.png";
import mark from "@/assets/brand/mark.png";

/** The "A" from the official logo, on its Cornsilk square. The name is written beside it, so it is decorative. */
export function LogoMark({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-block shrink-0 overflow-hidden rounded-xl bg-cornsilk ${className}`}>
      <Image src={mark} alt="" className="size-full" priority />
    </span>
  );
}

/** The full official logo, with the name and slogan. */
export function FullLogo({ className = "" }: { className?: string }) {
  return <Image src={fullLogo} alt="AhaPuzzle: Think • Solve • Have Fun!" className={className} priority />;
}

export function Wordmark({ withTagline = true }: { withTagline?: boolean }) {
  return (
    <span className="flex items-center gap-3 text-cornsilk">
      <LogoMark className="size-11" />
      <span>
        <span className="block text-xl leading-tight font-extrabold sm:text-2xl">
          Aha<span className="text-clay">Puzzle</span> Studio
        </span>
        {withTagline && <span className="hidden text-sm font-medium sm:block">Think • Solve • Have Fun!</span>}
      </span>
    </span>
  );
}
