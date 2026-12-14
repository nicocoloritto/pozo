import { useFocusEffect, useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown, FadeOutUp, useReducedMotion } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import CercaTuyoPanel from '../../components/CercaTuyoPanel';
import PressableScale from '../../components/PressableScale';
import ReclamosMap from '../../components/ReclamosMap';
import { categoryLabels, categoryOrder, categoryTints } from '../../constants/categories';
import { statusColors, statusLabels } from '../../constants/status';
import { useAuth } from '../../contexts/AuthContext';
import { useEspacioTabBar } from '../../hooks/useEspacioTabBar';
import { mensajeDeError } from '../../lib/mensajeDeError';
import { ESTADOS_RECLAMO, obtenerReclamosParaMapa } from '../../services/reclamos';
import type { Categoria, EstadoReclamo, Reclamo } from '../../types/reclamo';
import { colors, fonts, fontSizes, radii, shadows, spacing } from '../../theme';

type FilterChipProps = {
  label: string;
  dotColor: string;
  active: boolean;
  onPress: () => void;
};

function FilterChip({ label, dotColor, active, onPress }: FilterChipProps) {
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      accessibilityLabel={`Filtrar por ${label}`}
      onPress={onPress}
      pressedScale={0.92}
      style={[styles.chip, active && styles.chipActive]}
    >
      <View style={[styles.chipDot, { backgroundColor: dotColor }]} />
      <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
    </PressableScale>
  );
}

export default function MapScreen() {
  const router = useRouter();
  const espacioTabBar = useEspacioTabBar();
  const reducedMotion = useReducedMotion();
  const { user } = useAuth();
  // router.setParams manda SET_PARAMS al navegador raíz y el param termina en la ruta
  // "(tabs)", no en esta pantalla: reclamoId nunca se borraba. navigation.setParams actúa
  // sobre la ruta de esta pantalla.
  const navigation = useNavigation<{ setParams: (params: { reclamoId?: string }) => void }>();
  // Viene del mini mapa de un Detalle: el reclamo que hay que mostrar centrado.
  const { reclamoId } = useLocalSearchParams<{ reclamoId?: string }>();
  const reclamoIdRef = useRef(reclamoId);
  reclamoIdRef.current = reclamoId;
  // Ref para que la función sea estable aunque useNavigation devuelva otro objeto: si
  // cambiara, useFocusEffect volvería a leer los reclamos en cada render.
  const navigationRef = useRef(navigation);
  navigationRef.current = navigation;
  const limpiarReclamoId = useCallback(() => navigationRef.current.setParams({ reclamoId: undefined }), []);

  const [avisoFiltros, setAvisoFiltros] = useState(false);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);
  const [reclamos, setReclamos] = useState<Reclamo[] | null>(null);
  const [categoriaFiltro, setCategoriaFiltro] = useState<Set<Categoria>>(new Set());
  const [estadoFiltro, setEstadoFiltro] = useState<Set<EstadoReclamo>>(new Set());

  // Se recarga cada vez que la tab vuelve a estar en foco: así se ven los reclamos
  // recién publicados o confirmados.
  const cargar = useCallback(() => {
    obtenerReclamosParaMapa()
      .then((lista) => {
        setErrorCarga(null);
        setReclamos(lista);
        // Con la lista recién leída: si el reclamo pedido ya no existe, se descarta el
        // parámetro para que no quede pendiente.
        const pedido = reclamoIdRef.current;
        if (pedido && !lista.some((r) => r.id === pedido)) limpiarReclamoId();
      })
      .catch((err) => setErrorCarga(mensajeDeError(err, 'No pudimos cargar los reclamos.')));
  }, [limpiarReclamoId]);

  useFocusEffect(cargar);

  // Si el reclamo pedido no pasa los filtros activos, se limpian (y se avisa) para que se
  // vea igual.
  useEffect(() => {
    if (!reclamoId || !reclamos) return;
    const objetivo = reclamos.find((r) => r.id === reclamoId);
    if (!objetivo) return;
    const pasaFiltros =
      (categoriaFiltro.size === 0 || categoriaFiltro.has(objetivo.category)) &&
      (estadoFiltro.size === 0 || estadoFiltro.has(objetivo.status));
    if (!pasaFiltros) {
      setCategoriaFiltro(new Set());
      setEstadoFiltro(new Set());
      setAvisoFiltros(true);
    }
    // Solo cuando llega un pedido nuevo o datos nuevos, no en cada cambio de filtro.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reclamoId, reclamos]);

  useEffect(() => {
    if (!avisoFiltros) return;
    const timeout = setTimeout(() => setAvisoFiltros(false), 4000);
    return () => clearTimeout(timeout);
  }, [avisoFiltros]);

  function toggleCategoria(categoria: Categoria) {
    setCategoriaFiltro((prev) => {
      const next = new Set(prev);
      if (next.has(categoria)) next.delete(categoria);
      else next.add(categoria);
      return next;
    });
  }

  function toggleEstado(estado: EstadoReclamo) {
    setEstadoFiltro((prev) => {
      const next = new Set(prev);
      if (next.has(estado)) next.delete(estado);
      else next.add(estado);
      return next;
    });
  }

  // Memoizada: un array nuevo en cada render rearmaba el índice de supercluster del mapa.
  const reclamosFiltrados = useMemo(
    () =>
      (reclamos ?? []).filter((reclamo) => {
        if (categoriaFiltro.size > 0 && !categoriaFiltro.has(reclamo.category)) return false;
        if (estadoFiltro.size > 0 && !estadoFiltro.has(reclamo.status)) return false;
        return true;
      }),
    [reclamos, categoriaFiltro, estadoFiltro]
  );

  // De arriba hacia abajo: encabezado, filtros, el mapa en su recuadro y "Cerca tuyo". El mapa
  // ocupa lo que queda libre y termina antes de la barra de pestañas: no hay nada detrás de
  // los controles ni de la barra.
  return (
    <SafeAreaView style={[styles.container, { paddingBottom: espacioTabBar + spacing.sm }]} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.greeting} numberOfLines={1}>
          Hola{user ? `, ${user.firstName}` : ''}
        </Text>
        <Text style={styles.title} numberOfLines={1}>
          ¿Qué pasa en tu barrio?
        </Text>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filterRow}
        style={styles.filterScroll}
      >
        {categoryOrder.map((categoria) => (
          <FilterChip
            key={categoria}
            label={categoryLabels[categoria]}
            dotColor={categoryTints[categoria].base}
            active={categoriaFiltro.has(categoria)}
            onPress={() => toggleCategoria(categoria)}
          />
        ))}
        <View style={styles.filterDivider} />
        {ESTADOS_RECLAMO.map((estado) => (
          <FilterChip
            key={estado}
            label={statusLabels[estado]}
            dotColor={statusColors[estado]}
            active={estadoFiltro.has(estado)}
            onPress={() => toggleEstado(estado)}
          />
        ))}
      </ScrollView>

      {avisoFiltros && (
        <Animated.View
          entering={reducedMotion ? undefined : FadeInDown.springify().damping(15)}
          exiting={reducedMotion ? undefined : FadeOutUp}
          style={styles.aviso}
        >
          <Text style={styles.avisoText}>Quitamos los filtros para mostrar ese reclamo.</Text>
        </Animated.View>
      )}
      {errorCarga && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Reintentar la carga de reclamos"
          onPress={cargar}
          style={styles.aviso}
        >
          <Text style={styles.avisoText}>{errorCarga} Tocá para reintentar.</Text>
        </Pressable>
      )}

      <View style={styles.mapFrame}>
        <ReclamosMap
          reclamos={reclamosFiltrados}
          loading={reclamos === null}
          enfocarId={reclamoId}
          onEnfocado={limpiarReclamoId}
          centrarEnUsuario
          onOpenReclamo={(reclamo) => router.push(`/reclamos/${reclamo.id}`)}
        />
      </View>

      <CercaTuyoPanel
        style={styles.nearby}
        reclamos={reclamosFiltrados}
        onOpenReclamo={(reclamo) => router.push(`/reclamos/${reclamo.id}`)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  header: {
    marginHorizontal: spacing.lg,
    marginTop: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: radii.lg,
    backgroundColor: colors.surface,
    gap: 2,
    ...shadows.float,
  },
  greeting: {
    fontFamily: fonts.bodyMedium,
    fontSize: fontSizes.sm,
    color: colors.inkSoft,
  },
  title: {
    fontFamily: fonts.display,
    fontSize: fontSizes.xl + 2,
    color: colors.ink,
    letterSpacing: -0.5,
  },
  filterScroll: {
    flexGrow: 0,
    marginTop: spacing.xs,
  },
  filterRow: {
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
    alignItems: 'center',
  },
  filterDivider: {
    width: 1,
    height: 22,
    backgroundColor: colors.line,
    marginHorizontal: spacing.xs,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
    ...shadows.card,
  },
  chipActive: {
    backgroundColor: colors.cobalt,
  },
  chipDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  chipText: {
    fontFamily: fonts.bodySemiBold,
    fontSize: fontSizes.sm,
    color: colors.ink,
  },
  chipTextActive: {
    color: colors.surface,
  },
  aviso: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.sm,
    backgroundColor: colors.cobalt,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radii.pill,
  },
  avisoText: {
    fontFamily: fonts.bodyMedium,
    fontSize: fontSizes.xs + 1,
    color: colors.surface,
    textAlign: 'center',
  },
  // El recuadro del mapa: ocupa el alto que dejan libre el encabezado y "Cerca tuyo".
  mapFrame: {
    flex: 1,
    minHeight: 220,
    marginHorizontal: spacing.lg,
    borderRadius: radii.xl,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surfaceAlt,
  },
  // Más bajo que antes para dejarle lugar al mapa; la lista se desplaza adentro.
  nearby: {
    maxHeight: 230,
  },
});
