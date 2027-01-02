import { memo } from "react";
import { INKS, inkFor, type Ink } from "@/components/brand/tear";
import { getInitials } from "@/components/user-display";

export interface SharePiece {
  id: string;
  name: string;
  share: number;
  paid: number;
  /** What to write on the piece instead of initials. */
  mark?: string;
  /** Colour by position, for people without names. */
  ink?: Ink;
}

const DEPTHS = [3, 9, 2, 10, 4, 8, 2];
const TILTS = [-2, 1.6, -1.2, 1, 2];
const ROWS = [0, 17, 33, 50, 67, 83, 100];
/** Past this many people the pieces are too narrow for letters. */
const MAX_NAMED = 8;
/** Written twice, light on the filled part and dark on the rest, so a half-paid piece stays readable. */
const LETTERS = "absolute bottom-1.5 left-3.5 whitespace-nowrap text-[13px] font-bold leading-none";

/** Neighbours share one tear: the right side of a piece fits the left side of the next. */
function pieceClip(index: number, last: boolean) {
  const left = ROWS.map((y, row) => `${index ? DEPTHS[(row + index) % 7] : 0}px ${y}%`);
  const right = ROWS.map((y, row) => `${last ? "100%" : `calc(100% - ${12 - DEPTHS[(row + index + 1) % 7]}px)`} ${y}%`).reverse();
  return `polygon(${[...left, ...right].join(",")})`;
}

/** The bill torn into one piece per person, sized by share. Only for planning a split; `BillStrip` shows who has paid. */
export const ShareStrip = memo(function ShareStrip({ pieces }: { pieces: SharePiece[] }) {
  const total = pieces.reduce((sum, piece) => sum + piece.share, 0);
  const named = pieces.length <= MAX_NAMED;
  if (pieces.length < 2 || total <= 0) return null;

  return (
    <div
      aria-hidden
      className="flex h-14 items-stretch pl-1.5 md:h-[4.25rem]"
    >
      {pieces.map((piece, i) => {
        const part = piece.share > 0 ? Math.min(1, piece.paid / piece.share) : 1;
        const done = part > 0.999;
        const ink = INKS[piece.ink ?? inkFor(piece.name)][0];
        return (
          <span
            key={piece.id}
            className="relative -ml-1.5 block min-w-5 basis-0 transition-transform duration-500 ease-[cubic-bezier(.3,1.4,.5,1)] motion-reduce:transition-none"
            style={{
              // Small shares stay visible; big ones do not push the others out
              flexGrow: Math.max(0.5, Math.min(3, (piece.share / total) * pieces.length)),
              clipPath: pieceClip(i, i === pieces.length - 1),
              background: `color-mix(in srgb, ${ink} 26%, var(--card))`,
              transform: done ? undefined : `translateY(4px) rotate(${TILTS[i % 5]}deg) scale(.94)`,
            }}
          >
            <span
              className="absolute inset-y-0 left-0 z-10 overflow-hidden transition-[width] duration-500 ease-out motion-reduce:transition-none"
              style={{ width: `${part * 100}%`, background: ink }}
            >
              {named ? <span className={`${LETTERS} text-white`}>{piece.mark ?? getInitials(piece.name)}</span> : null}
            </span>
            {named ? <span className={`${LETTERS} text-foreground`}>{piece.mark ?? getInitials(piece.name)}</span> : null}
          </span>
        );
      })}
    </div>
  );
});
