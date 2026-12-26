import { useRef } from "react";
import { SERIES } from "./nirfUtils";

// Colour follows the institution: a key keeps its slot while it stays selected,
// so removing one institution never repaints the others.
export default function useSeriesColors(keys) {
  const map = useRef({});
  for (const k of Object.keys(map.current)) if (!keys.includes(k)) delete map.current[k];
  for (const k of keys) {
    if (map.current[k] === undefined) {
      const used = new Set(Object.values(map.current));
      map.current[k] = SERIES.findIndex((_, i) => !used.has(i));
    }
  }
  return (k) => SERIES[map.current[k]] ?? "#9ca3af";
}
