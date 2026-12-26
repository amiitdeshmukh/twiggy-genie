/* The Twiggy Genie mark: a wisp rising from a bowl. app/icon.svg draws the same
   two paths. strokeWidth is on lucide's 24px grid so it sits with other icons. */
import type { SVGProps } from "react";

export function GenieGlyph({ size = 22, strokeWidth = 0, ...props }: SVGProps<SVGSVGElement> & { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="7 6 50 52" fill="currentColor" stroke="currentColor"
      strokeLinejoin="round" strokeWidth={Number(strokeWidth) * 2} aria-hidden {...props}>
      <path d="M10 37h44c0 11-9.8 18-22 18S10 48 10 37Z" />
      <path d="M31 32c-9-6-6-12 2-14 5-1.5 5-6 1-10 11 2 14 12 6 17-5 3-9 4-9 7Z" />
    </svg>
  );
}
