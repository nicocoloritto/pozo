// La fecha estimada es un día sin hora: el servidor la manda y la recibe como "AAAA-MM-DD"
// (ver pozo-backend/src/domain/fechas.ts). No se pasa por `new Date()`: "2026-12-10" se leería
// como la medianoche UTC, que en Argentina (UTC-3) todavía es el 9 a las 21 h, y se vería el
// día anterior. Los instantes (createdAt, historial, notas) sí llegan en UTC con "Z" y se
// muestran con toLocaleString, en la zona del teléfono.

const dosDigitos = (n: number) => String(n).padStart(2, '0');

// "AAAA-MM-DD" → "DD/MM/AAAA". Toma solo los primeros 10 caracteres, por si llega un ISO completo.
export function formatearDia(dia: string): string {
  const [anio, mes, d] = dia.slice(0, 10).split('-');
  return `${d}/${mes}/${anio}`;
}

// El día de una fecha del calendario local del teléfono, como "AAAA-MM-DD".
export function aDia(fecha: Date): string {
  return `${fecha.getFullYear()}-${dosDigitos(fecha.getMonth() + 1)}-${dosDigitos(fecha.getDate())}`;
}
