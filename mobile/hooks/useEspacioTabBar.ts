import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { spacing } from '../theme';

// Alto de la barra de pestañas flotante (app/(tabs)/_layout.tsx y app/(admin)/_layout.tsx).
export const ALTO_TAB_BAR = 68;

// Distancia de la barra al borde inferior de la pantalla: el área segura del teléfono, o un
// margen mínimo si no tiene.
export function useSeparacionTabBar(): number {
  return Math.max(useSafeAreaInsets().bottom, spacing.md);
}

// Cuánto espacio, desde abajo, tapa la barra flotante. Las pantallas que llegan hasta el borde
// (como el mapa) lo dejan libre para que nada quede escondido detrás de la barra.
export function useEspacioTabBar(): number {
  return ALTO_TAB_BAR + useSeparacionTabBar();
}
