import { GLYPHS, type GlyphName } from '../render/glyphs';
import { glyph, valueIcon } from '../render/staffSvg';
import { SPACE } from '../render/metrics';

export const ValueIcon = ({ value, rest = false, size = 40 }: { value: number; rest?: boolean; size?: number }) => (
  <svg width={size} height={size * 1.5} viewBox="0 0 40 60" aria-hidden="true" dangerouslySetInnerHTML={{ __html: valueIcon(value, rest) }} />
);

export function Sign({ name }: { name: GlyphName }) {
  const w = GLYPHS[name].right * SPACE * 0.62;
  return <svg width="20" height="44" viewBox="0 0 20 44" aria-hidden="true" dangerouslySetInnerHTML={{ __html: glyph(name, 10 - w / 2, 22, 0.62) }} />;
}
