import type { ReactElement } from 'react';
import Svg, { Circle, Path } from 'react-native-svg';
import { I, type IconName as ProtoIcon } from './icons.generated';

/**
 * Íconos de las extensiones aprobadas (fases 9–15): mismo trazo y viewBox 24 que `svgI(k)` del prototipo.
 * Van aparte porque icons.generated.tsx se regenera desde el prototipo.
 */
const X = {
  paw: (
    <>
      <Circle cx="6.5" cy="10" r="1.8" />
      <Circle cx="10" cy="6" r="1.8" />
      <Circle cx="14" cy="6" r="1.8" />
      <Circle cx="17.5" cy="10" r="1.8" />
      <Path d="M12 11.5c-2.6 0-5 2.9-5 5.4 0 1.6 1.2 2.6 2.7 2.6 1 0 1.5-.5 2.3-.5s1.3.5 2.3.5c1.5 0 2.7-1 2.7-2.6 0-2.5-2.4-5.4-5-5.4z" />
    </>
  ),
  syringe: <Path d="m17 3 4 4M19 5l-9.5 9.5M14 6l4 4M7 13l4 4M8.5 15.5 4 20M12 8l4 4-6.5 6.5-4-4z" />,
  pill: (
    <>
      <Path d="M10.5 20.5a4.95 4.95 0 0 1-7-7l7-7a4.95 4.95 0 0 1 7 7z" />
      <Path d="m7 10 7 7" />
    </>
  ),
  heart: <Path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />,
};

export type IconName = ProtoIcon | keyof typeof X;
const ALL = { ...I, ...X } as Record<IconName, ReactElement>;

/**
 * Ícono `svgI(k)` del prototipo de la app: viewBox 24, trazo del color actual y sin relleno.
 * Tamaños y grosores del CSS del prototipo: tabs 24/1.9, .ib 22/2, .btn 18/2, .ico 23/1.9, .tile 26/1.9.
 */
export function Icon({ name, size = 24, color, strokeWidth = 1.9, fill = 'none' }: { name: IconName; size?: number; color: string; strokeWidth?: number; fill?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" stroke={color} fill={fill} strokeWidth={strokeWidth}>
      {ALL[name]}
    </Svg>
  );
}
