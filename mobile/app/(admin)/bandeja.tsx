import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, Image, Pressable, RefreshControl, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import EmptyState from '../../components/EmptyState';
import FiltrosMunicipioModal from '../../components/FiltrosMunicipioModal';
import ReclamoCardSkeleton from '../../components/ReclamoCardSkeleton';
import StatusStamp from '../../components/StatusStamp';
import { categoryLabels } from '../../constants/categories';
import { peligrosidadColors, peligrosidadLabels } from '../../constants/status';
import { useAuth } from '../../contexts/AuthContext';
import { mensajeDeError } from '../../lib/mensajeDeError';
import { aplicarFiltros, FILTROS_VACIOS, hayFiltrosActivos, seccionDe } from '../../lib/filtrosMunicipio';
import type { FiltrosMunicipio, Seccion } from '../../lib/filtrosMunicipio';
import { fotoSource } from '../../lib/fotoReclamo';
import { nivelPeligrosidad, ORDEN_PELIGROSIDAD } from '../../lib/peligrosidad';
import { resumenVerificacion } from '../../lib/verificacion';
import { obtenerReclamosPorMunicipio } from '../../services/reclamos';
import type { Reclamo } from '../../types/reclamo';
import { colors, fonts, fontSizes, radii, shadows, spacing } from '../../theme';

function daysSince(iso: string): number {
  return Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / (1000 * 60 * 60 * 24)));
}

export default function BandejaScreen() {
  const router = useRouter();
  const { user } = useAuth();

  const [reclamos, setReclamos] = useState<Reclamo[] | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [segmento, setSegmento] = useState<Seccion>('nuevos');
  const [busqueda, setBusqueda] = useState('');
  const [filtros, setFiltros] = useState<FiltrosMunicipio>(FILTROS_VACIOS);
  const [filtrosAbiertos, setFiltrosAbiertos] = useState(false);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);

  const municipioId = user && user.rol === 'admin' ? user.municipioId : null;

  const cargar = useCallback(async () => {
    if (!municipioId) return;
    try {
      setReclamos(await obtenerReclamosPorMunicipio());
      setErrorCarga(null);
    } catch (err) {
      setErrorCarga(mensajeDeError(err));
    }
  }, [municipioId]);

  // Se recarga cada vez que la tab vuelve a estar en foco: así aparecen los reclamos
  // recién publicados y los cambios de estado hechos desde el Detalle.
  useFocusEffect(
    useCallback(() => {
      cargar();
    }, [cargar])
  );

  async function handleRefresh() {
    setRefreshing(true);
    await cargar();
    setRefreshing(false);
  }

  if (!municipioId) return null;

  const porSegmento = (reclamos ?? []).filter((r) => seccionDe(r) === segmento);

  const cuenta = (seccion: Seccion) => (reclamos ?? []).filter((r) => seccionDe(r) === seccion).length;
  const contadores = { nuevos: cuenta('nuevos'), gestion: cuenta('gestion'), cerrados: cuenta('cerrados') };

  const textoBusqueda = busqueda.trim().toLowerCase();
  const filtrados = aplicarFiltros(porSegmento, filtros).filter(
    (r) => !textoBusqueda || r.address?.toLowerCase().includes(textoBusqueda)
  );

  // Primero los rojos, después amarillos y verdes; dentro de cada nivel, por puntaje.
  const ordenados = [...filtrados].sort(
    (a, b) =>
      ORDEN_PELIGROSIDAD[nivelPeligrosidad(a)] - ORDEN_PELIGROSIDAD[nivelPeligrosidad(b)] || b.prioridad - a.prioridad
  );
  const filtrosActivos = hayFiltrosActivos(filtros);

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.title}>Bandeja</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Filtros"
          onPress={() => setFiltrosAbiertos(true)}
          style={[styles.filterButton, filtrosActivos && styles.filterButtonActive]}
        >
          <Ionicons name="options-outline" size={18} color={filtrosActivos ? colors.bg : colors.ink} />
        </Pressable>
      </View>

      <View style={styles.searchBox}>
        <Ionicons name="search-outline" size={16} color={colors.inkSoft} />
        <TextInput
          style={styles.searchInput}
          placeholder="Buscar por dirección…"
          placeholderTextColor={colors.inkSoft}
          value={busqueda}
          onChangeText={setBusqueda}
        />
      </View>

      <View style={styles.segments}>
        {(
          [
            ['nuevos', 'Nuevos'],
            ['gestion', 'En gestión'],
            ['cerrados', 'Cerrados'],
          ] as const
        ).map(([key, label]) => (
          <Pressable
            key={key}
            onPress={() => setSegmento(key)}
            accessibilityRole="button"
            accessibilityLabel={`Ver ${label}`}
            style={[styles.segment, segmento === key && styles.segmentActive]}
          >
            <Text style={[styles.segmentText, segmento === key && styles.segmentTextActive]}>
              {label} · {contadores[key]}
            </Text>
          </Pressable>
        ))}
      </View>

      {reclamos === null && errorCarga ? (
        <EmptyState icon="cloud-offline-outline" message={errorCarga} actionLabel="Reintentar" onAction={cargar} />
      ) : reclamos === null ? (
        <View style={styles.list}>
          {[1, 2, 3].map((n) => (
            <ReclamoCardSkeleton key={n} />
          ))}
        </View>
      ) : (
        <FlatList
          data={ordenados}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={colors.inkSoft} />
          }
          ListEmptyComponent={
            <EmptyState
              icon="file-tray-outline"
              message={
                filtrosActivos || textoBusqueda
                  ? 'Ningún reclamo coincide con el filtro.'
                  : 'No hay reclamos en esta bandeja todavía.'
              }
            />
          }
          renderItem={({ item }) => (
            <BandejaRow reclamo={item} onPress={() => router.push(`/admin-reclamo/${item.id}`)} />
          )}
        />
      )}

      <FiltrosMunicipioModal
        visible={filtrosAbiertos}
        municipioId={municipioId}
        filtros={filtros}
        onClose={() => setFiltrosAbiertos(false)}
        onApply={setFiltros}
      />
    </SafeAreaView>
  );
}

function BandejaRow({ reclamo, onPress }: { reclamo: Reclamo; onPress: () => void }) {
  const { atrasado } = reclamo;
  const nivel = nivelPeligrosidad(reclamo);
  const { yaNoEsta, posiblementeResuelto } = resumenVerificacion(reclamo, null);

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Reclamo de ${categoryLabels[reclamo.category]} en ${reclamo.address ?? 'ubicación sin resolver'}${atrasado ? ', atrasado' : ''}, ${peligrosidadLabels[nivel].toLowerCase()}${posiblementeResuelto ? ', posiblemente resuelto' : ''}`}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <View style={styles.rowPhotoWrap}>
        <Image source={fotoSource(reclamo)} style={styles.rowPhoto} resizeMode="cover" />
        <View style={styles.daysPill}>
          <Text style={styles.rowDays}>{daysSince(reclamo.createdAt)}d</Text>
        </View>
      </View>
      <View style={styles.rowBody}>
        <View style={styles.rowTopLine}>
          <Text style={styles.rowTitle} numberOfLines={1}>
            {categoryLabels[reclamo.category]}
          </Text>
          <View accessible accessibilityLabel={peligrosidadLabels[nivel]}>
            <Ionicons name="warning" size={18} color={peligrosidadColors[nivel]} />
          </View>
        </View>
        {/* Los avisos van en su propia línea (y bajan a otra si no entran) para no
            achicar el título ni salirse de la tarjeta. */}
        {(posiblementeResuelto || atrasado) && (
          <View style={styles.chips}>
            {posiblementeResuelto && (
              <View style={styles.resueltoChip}>
                <Text style={styles.chipText} numberOfLines={1}>
                  Posiblemente resuelto
                </Text>
              </View>
            )}
            {atrasado && (
              <View style={styles.atrasadoChip}>
                <Text style={styles.chipText} numberOfLines={1}>
                  Atrasado
                </Text>
              </View>
            )}
          </View>
        )}
        <Text style={styles.rowAddress} numberOfLines={1}>
          {reclamo.address ?? 'Ubicación sin resolver'} · {reclamo.neighborhood ?? '—'}
        </Text>
        <View style={styles.rowFooter}>
          <StatusStamp status={reclamo.status} />
          <Text style={styles.rowMeta} numberOfLines={1}>
            {reclamo.confirmaciones.length} sigue · {yaNoEsta} ya no está
          </Text>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
  },
  title: {
    fontFamily: fonts.display,
    fontSize: fontSizes.xl,
    color: colors.ink,
  },
  filterButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterButtonActive: {
    backgroundColor: colors.cobalt,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginHorizontal: spacing.lg,
    marginTop: spacing.sm,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    ...shadows.card,
  },
  searchInput: {
    flex: 1,
    fontFamily: fonts.body,
    fontSize: fontSizes.sm,
    color: colors.ink,
  },
  segments: {
    flexDirection: 'row',
    gap: spacing.xs,
    marginHorizontal: spacing.lg,
    marginTop: spacing.sm,
    marginBottom: spacing.md,
  },
  segment: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: spacing.sm,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceAlt,
  },
  segmentActive: {
    backgroundColor: colors.cobalt,
  },
  segmentText: {
    fontFamily: fonts.bodySemiBold,
    fontSize: fontSizes.xs,
    color: colors.ink,
  },
  segmentTextActive: {
    color: colors.surface,
  },
  list: {
    paddingHorizontal: spacing.lg,
    paddingBottom: 120,
    gap: spacing.sm,
  },
  pressed: {
    opacity: 0.7,
  },
  row: {
    flexDirection: 'row',
    gap: spacing.md,
    padding: spacing.sm,
    borderRadius: radii.lg,
    backgroundColor: colors.surface,
    ...shadows.card,
  },
  rowPhotoWrap: {
    width: 76,
    height: 76,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowPhoto: {
    width: '100%',
    height: '100%',
    borderRadius: radii.md,
  },
  daysPill: {
    position: 'absolute',
    left: 5,
    bottom: 5,
    borderRadius: radii.pill,
    backgroundColor: 'rgba(23,32,42,0.76)',
    paddingHorizontal: spacing.xs + 2,
    paddingVertical: 2,
  },
  rowDays: {
    fontFamily: fonts.bodyBold,
    fontSize: fontSizes.xs,
    color: colors.surface,
  },
  rowBody: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  rowTopLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.xs,
  },
  rowTitle: {
    fontFamily: fonts.bodyBold,
    fontSize: fontSizes.md,
    color: colors.ink,
    flexShrink: 1,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  resueltoChip: {
    borderRadius: radii.pill,
    backgroundColor: colors.limeSoft,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
  },
  atrasadoChip: {
    borderRadius: radii.pill,
    backgroundColor: colors.pinkSoft,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
  },
  chipText: {
    fontFamily: fonts.bodySemiBold,
    fontSize: fontSizes.xs,
    color: colors.ink,
  },
  rowAddress: {
    fontFamily: fonts.body,
    fontSize: fontSizes.sm,
    color: colors.inkSoft,
  },
  rowFooter: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    columnGap: spacing.sm,
    rowGap: 4,
    marginTop: 4,
  },
  rowMeta: {
    flexShrink: 1,
    fontFamily: fonts.body,
    fontSize: fontSizes.xs,
    color: colors.inkSoft,
  },
});
