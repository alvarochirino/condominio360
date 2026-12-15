import Svg from 'react-native-svg';
import { I, type IconName } from './icons.generated';

export type { IconName };

/**
 * Ícono `svgI(k)` del prototipo de la app: viewBox 24, trazo del color actual y sin relleno.
 * Tamaños y grosores del CSS del prototipo: tabs 24/1.9, .ib 22/2, .btn 18/2, .ico 23/1.9, .tile 26/1.9.
 */
export function Icon({ name, size = 24, color, strokeWidth = 1.9, fill = 'none' }: { name: IconName; size?: number; color: string; strokeWidth?: number; fill?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" stroke={color} fill={fill} strokeWidth={strokeWidth}>
      {I[name]}
    </Svg>
  );
}
