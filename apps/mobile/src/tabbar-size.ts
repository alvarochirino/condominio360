/** Medidas de la barra en dos filas (fase 15). Aparte de TabBar.tsx pa’ que kit/ui las usen sin ciclos. */
export const TAB_ROW1_H = 60;
export const TAB_ROW2_H = 50;
export const TAB_GAP = 10;
/** Alto total que ocupa la barra (dos filas + separación inferior), sin contar el inset del sistema. */
export const TAB_BAR_HEIGHT = TAB_ROW1_H + TAB_ROW2_H + TAB_GAP;
/** Relleno inferior que dejan Page y Screen pa’ que la barra no tape contenido. */
export const TAB_BAR_SPACE = TAB_BAR_HEIGHT + 24;
