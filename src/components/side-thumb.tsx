import { useEffect, useRef } from "react";
import { SIDE_VIEWBOX_FRONT, SideView } from "@/sideview";
import { VISEMES, type VisemeId } from "@/visemes";
import { cn } from "@/lib/utils";

/** A still side view of one mouth shape. */
export function SideThumb({ id, className }: { id: VisemeId; className?: string }) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = host.current!;
    new SideView(el, `Side view of the tongue for ${id}`, false, SIDE_VIEWBOX_FRONT).render(VISEMES[id]);
    return () => void (el.innerHTML = "");
  }, [id]);
  return <div ref={host} className={cn("avatar overflow-hidden", className)} />;
}
