import Svg, { Circle, Path } from "react-native-svg";

interface MetronomeGlyphProps {
  size?: number;
  color?: string;
}

/**
 * A small metronome pictogram. Ionicons has no metronome, so the click toggle
 * draws one directly to keep the transport imagery consistent.
 */
export function MetronomeGlyph({
  size = 22,
  color = "#000000",
}: MetronomeGlyphProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M9 3h6l2.2 15.5H6.8L9 3Z"
        stroke={color}
        strokeWidth={1.6}
        strokeLinejoin="round"
      />
      <Path
        d="M12 18.2 15.2 6"
        stroke={color}
        strokeWidth={1.6}
        strokeLinecap="round"
      />
      <Circle cx={15.3} cy={5.8} r={1.6} fill={color} />
      <Path
        d="M5.5 21h13"
        stroke={color}
        strokeWidth={1.6}
        strokeLinecap="round"
      />
    </Svg>
  );
}
