import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Package,
  DollarSign,
  ArrowDownCircle,
  ArrowUpCircle,
  AlertTriangle,
  PackageX,
  CalendarClock,
  FileSignature,
  Plus,
  AlertCircle,
  SlidersHorizontal,
  RotateCcw,
  CheckCircle2,
  BarChart3,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from 'recharts';
import { useAuth } from '../context/auth';
import { reporteService } from '../services/reporteService';

const FORMATO_SOLES = new Intl.NumberFormat('es-PE', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function soles(valor) {
  return `S/ ${FORMATO_SOLES.format(Number(valor || 0))}`;
}

function aFechaLocal(date) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function calcularRangoPreset(preset) {
  const hoy = new Date();
  const hasta = aFechaLocal(hoy);

  if (preset === 'hoy') {
    return { desde: hasta, hasta };
  }
  if (preset === 'semana') {
    const inicio = new Date(hoy);
    inicio.setDate(hoy.getDate() - 6);
    return { desde: aFechaLocal(inicio), hasta };
  }
  if (preset === 'mes') {
    const inicio = new Date(hoy.getFullYear(), hoy.getMonth(), 1);
    return { desde: aFechaLocal(inicio), hasta };
  }
  if (preset === 'trimestre') {
    const inicio = new Date(hoy.getFullYear(), hoy.getMonth() - 2, 1);
    return { desde: aFechaLocal(inicio), hasta };
  }
  if (preset === 'anio') {
    const inicio = new Date(hoy.getFullYear(), 0, 1);
    return { desde: aFechaLocal(inicio), hasta };
  }
  return { desde: aFechaLocal(new Date(hoy.getFullYear(), hoy.getMonth() - 5, 1)), hasta };
}

const PRESETS = [
  { id: 'hoy', label: 'Hoy' },
  { id: 'semana', label: '7 días' },
  { id: 'mes', label: 'Este mes' },
  { id: 'trimestre', label: '3 meses' },
  { id: 'anio', label: 'Este año' },
  { id: 'personalizado', label: 'Rango' },
];

export default function DashboardView() {
  const { usuario } = useAuth();
  const navigate = useNavigate();

  const rangoInicial = useMemo(() => calcularRangoPreset('mes'), []);
  const [preset, setPreset] = useState('mes');
  const [desde, setDesde] = useState(rangoInicial.desde);
  const [hasta, setHasta] = useState(rangoInicial.hasta);
  const [turno, setTurno] = useState('TODOS');
  const [codigoCuenta, setCodigoCuenta] = useState('TODAS');
  const [tipoMovimiento, setTipoMovimiento] = useState('TODOS');
  const [diasVencimiento, setDiasVencimiento] = useState(30);
  const [verTodasCuentas, setVerTodasCuentas] = useState(false);

  const [resumen, setResumen] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelado = false;
    setCargando(true);
    setError('');

    reporteService
        .obtenerDashboard({
          desde,
          hasta,
          turno,
          codigoCuenta,
          tipoMovimiento,
          diasVencimiento,
        })
        .then((data) => {
          if (!cancelado) setResumen(data);
        })
        .catch((err) => {
          if (!cancelado) {
            setError(err.response?.data?.message || 'No se pudo cargar el panel principal.');
          }
        })
        .finally(() => {
          if (!cancelado) setCargando(false);
        });

    return () => {
      cancelado = true;
    };
  }, [desde, hasta, turno, codigoCuenta, tipoMovimiento, diasVencimiento]);

  const seleccionarPreset = (nuevoPreset) => {
    setPreset(nuevoPreset);
    if (nuevoPreset !== 'personalizado') {
      const r = calcularRangoPreset(nuevoPreset);
      setDesde(r.desde);
      setHasta(r.hasta);
    }
  };

  const reiniciarFiltros = () => {
    const r = calcularRangoPreset('mes');
    setPreset('mes');
    setDesde(r.desde);
    setHasta(r.hasta);
    setTurno('TODOS');
    setCodigoCuenta('TODAS');
    setTipoMovimiento('TODOS');
    setDiasVencimiento(30);
  };

  const rol = (resumen?.rol || usuario?.rol || 'SOLICITANTE').toUpperCase();
  const esSolicitante = rol === 'SOLICITANTE';
  const gestionaAlmacen = rol === 'ADMIN' || rol === 'ALMACENERO';

  const hayFiltrosActivos =
      preset !== 'mes' ||
      turno !== 'TODOS' ||
      codigoCuenta !== 'TODAS' ||
      tipoMovimiento !== 'TODOS' ||
      diasVencimiento !== 30;

  const evolucion = resumen?.evolucionMensual || [];
  const hayMovimientosEnGrafico = evolucion.some(
      (item) => Number(item.ingresos || 0) > 0 || Number(item.salidas || 0) > 0
  );

  const cuentasLista = resumen?.distribucionCuentas || [];
  const cuentasVisibles = verTodasCuentas ? cuentasLista : cuentasLista.slice(0, 6);

  const subtituloGrafico =
      resumen?.granularidad === 'HORA'
          ? 'Distribución por hora del día seleccionado'
          : resumen?.granularidad === 'DIA'
              ? 'Movimientos diarios en el período seleccionado'
              : 'Evolución mensual en el período seleccionado';

  return (
      <div className="space-y-5 min-w-0">
        {/* Cabecera simple y directa */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h2 className="text-3xl font-bold text-[#064c32]">
              {esSolicitante
                  ? `Panel de Área — ${resumen?.nombreArea || usuario?.nombreArea}`
                  : 'Panel Principal'}
            </h2>
            <p className="text-base text-slate-600 mt-0.5">
              {esSolicitante
                  ? 'Seguimiento de tus solicitudes PECOSA y disponibilidad de bienes.'
                  : 'Resumen valorizado PEPS del Almacén Central · IESTP Cañete.'}
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5">
            {gestionaAlmacen && (
                <button
                    type="button"
                    onClick={() => navigate('/movimientos')}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#064c32] hover:bg-[#053b27] text-white text-base font-semibold cursor-pointer"
                >
                  <Plus className="w-5 h-5" /> Nueva Entrada (NEA)
                </button>
            )}
            <button
                type="button"
                onClick={() => navigate('/solicitudes')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 text-base font-semibold cursor-pointer"
            >
              <FileSignature className="w-5 h-5 text-[#064c32]" />
              {esSolicitante
                  ? `Mis PECOSAs (${resumen?.pecosasEnProcesoTotal ?? 0})`
                  : `Por Firmar / Despachar (${resumen?.pecosasPendientesAccion ?? 0})`}
            </button>
          </div>
        </div>

        {/* Barra de filtros unificada */}
        <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-700">
              <SlidersHorizontal className="w-4 h-4 text-[#064c32]" />
              <span>Filtros</span>
            </div>

            {/* Presets rápidos de período */}
            <div className="flex flex-wrap gap-1.5">
              {PRESETS.map((p) => (
                  <button
                      key={p.id}
                      type="button"
                      onClick={() => seleccionarPreset(p.id)}
                      className={`px-3 py-1.5 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
                          preset === p.id
                              ? 'bg-[#064c32] text-white'
                              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                  >
                    {p.label}
                  </button>
              ))}
            </div>

            {hayFiltrosActivos && (
                <button
                    type="button"
                    onClick={reiniciarFiltros}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" /> Restablecer
                </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 pt-1">
            {preset === 'personalizado' && (
                <>
                  <div className="min-w-0">
                    <label className="block text-xs font-semibold text-slate-500 mb-1">Desde</label>
                    <input
                        type="date"
                        value={desde}
                        onChange={(e) => setDesde(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                    />
                  </div>
                  <div className="min-w-0">
                    <label className="block text-xs font-semibold text-slate-500 mb-1">Hasta</label>
                    <input
                        type="date"
                        value={hasta}
                        onChange={(e) => setHasta(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                    />
                  </div>
                </>
            )}

            <div className="min-w-0">
              <label className="block text-xs font-semibold text-slate-500 mb-1">Turno</label>
              <select
                  value={turno}
                  onChange={(e) => setTurno(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
              >
                <option value="TODOS">Todos los turnos</option>
                <option value="MANANA">Mañana (07:00 – 13:00)</option>
                <option value="TARDE">Tarde (13:00 – 19:00)</option>
                <option value="NOCHE">Noche (19:00 – 07:00)</option>
              </select>
            </div>

            {!esSolicitante && (
                <>
                  <div className="min-w-0 lg:col-span-2">
                    <label className="block text-xs font-semibold text-slate-500 mb-1">Cuenta Contable</label>
                    <select
                        value={codigoCuenta}
                        onChange={(e) => setCodigoCuenta(e.target.value)}
                        className="w-full min-w-0 px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                    >
                      <option value="TODAS">Todas las cuentas ({resumen?.cuentasDisponibles?.length || 0})</option>
                      {(resumen?.cuentasDisponibles || []).map((c) => (
                          <option key={c.codigo} value={c.codigo}>
                            {c.codigo} — {c.nombre}
                          </option>
                      ))}
                    </select>
                  </div>

                  <div className="min-w-0">
                    <label className="block text-xs font-semibold text-slate-500 mb-1">Movimientos</label>
                    <select
                        value={tipoMovimiento}
                        onChange={(e) => setTipoMovimiento(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                    >
                      <option value="TODOS">Ingresos y Salidas</option>
                      <option value="ENTRADAS">Solo Ingresos (NEA)</option>
                      <option value="SALIDAS">Solo Salidas (PECOSA)</option>
                    </select>
                  </div>

                  <div className="min-w-0">
                    <label className="block text-xs font-semibold text-slate-500 mb-1">Alerta Vencimiento</label>
                    <select
                        value={diasVencimiento}
                        onChange={(e) => setDiasVencimiento(Number(e.target.value))}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                    >
                      <option value={15}>Próximos 15 días</option>
                      <option value={30}>Próximos 30 días</option>
                      <option value={60}>Próximos 60 días</option>
                      <option value={90}>Próximos 90 días</option>
                    </select>
                  </div>
                </>
            )}
          </div>
        </div>

        {error && (
            <div className="flex items-center gap-3 p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-base">
              <AlertCircle className="w-5 h-5 shrink-0" />
              <span>{error}</span>
            </div>
        )}

        {cargando && !resumen ? (
            <div className="bg-white rounded-2xl p-10 border border-slate-200 text-center text-lg text-slate-500">
              Cargando indicadores...
            </div>
        ) : esSolicitante ? (
            /* Vista simplificada para Áreas Solicitantes */
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <button
                  type="button"
                  onClick={() => navigate('/solicitudes')}
                  className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm text-left hover:border-[#064c32] transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase text-slate-500">PECOSAs en Proceso</span>
                  <FileSignature className="w-6 h-6 text-amber-600" />
                </div>
                <p className="text-3xl font-bold text-slate-900 mt-2">{resumen?.pecosasEnProcesoTotal ?? 0}</p>
                <p className="text-sm text-emerald-700 font-medium mt-1">Ver estado de firmas →</p>
              </button>

              <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase text-slate-500">Despachadas en el Período</span>
                  <CheckCircle2 className="w-6 h-6 text-emerald-700" />
                </div>
                <p className="text-3xl font-bold text-[#064c32] mt-2">{resumen?.pecosasDespachadasPeriodo ?? 0}</p>
                <p className="text-sm text-slate-500 mt-1">Atendidas por Almacén</p>
              </div>

              <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase text-slate-500">Bienes Activos en Catálogo</span>
                  <Package className="w-6 h-6 text-[#064c32]" />
                </div>
                <p className="text-3xl font-bold text-slate-900 mt-2">{resumen?.totalProductosActivos ?? 0}</p>
                <p className="text-sm text-slate-500 mt-1">Disponibles para solicitar</p>
              </div>
            </div>
        ) : (
            <>
              {/* 4 KPIs principales limpios */}
              <div className={`grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 ${cargando ? 'opacity-60' : ''}`}>
                <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase text-slate-500">Valorización PEPS</span>
                    <DollarSign className="w-5 h-5 text-[#064c32]" />
                  </div>
                  <p className="text-2xl font-bold text-[#064c32] mt-2">
                    {soles(resumen?.valorizacionTotalPeps)}
                  </p>
                  <p className="text-sm text-slate-500 mt-1">
                    {resumen?.totalProductosActivos ?? 0} bienes activos
                  </p>
                </div>

                <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase text-slate-500">Ingresos del Período</span>
                    <ArrowDownCircle className="w-5 h-5 text-emerald-700" />
                  </div>
                  <p className="text-2xl font-bold text-slate-900 mt-2">
                    {soles(resumen?.ingresosPeriodo)}
                  </p>
                  <p className="text-sm text-slate-500 mt-1">Notas de Entrada (NEA)</p>
                </div>

                <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase text-slate-500">Salidas del Período</span>
                    <ArrowUpCircle className="w-5 h-5 text-red-600" />
                  </div>
                  <p className="text-2xl font-bold text-slate-900 mt-2">
                    {soles(resumen?.salidasPeriodo)}
                  </p>
                  <p className="text-sm text-slate-500 mt-1">
                    {resumen?.pecosasDespachadasPeriodo ?? 0} PECOSA(s) despachadas
                  </p>
                </div>

                <button
                    type="button"
                    onClick={() => navigate('/reportes')}
                    className="bg-white rounded-2xl p-5 border border-slate-200 hover:border-red-300 shadow-sm text-left transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase text-slate-500">Stock Crítico / Mínimo</span>
                    <AlertTriangle className="w-5 h-5 text-red-600" />
                  </div>
                  <p className="text-2xl font-bold text-red-700 mt-2">
                    {resumen?.stockCriticoCount ?? 0} bienes
                  </p>
                  <p className="text-sm text-slate-500 mt-1">
                    {resumen?.sinExistenciasCount ?? 0} agotados · Ver alertas →
                  </p>
                </button>
              </div>

              {/* Franja compacta de alertas rápidas */}
              <div className="bg-white rounded-2xl px-5 py-3.5 border border-slate-200 shadow-sm flex flex-wrap items-center gap-3 text-sm">
                <span className="font-bold text-slate-600 mr-1">Accesos rápidos:</span>

                <button
                    type="button"
                    onClick={() => navigate('/solicitudes')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-50 text-amber-800 font-semibold hover:bg-amber-100 cursor-pointer"
                >
                  <FileSignature className="w-4 h-4" />
                  Pendientes: {resumen?.pecosasPendientesAccion ?? 0}
                </button>

                <button
                    type="button"
                    onClick={() => navigate(gestionaAlmacen ? '/movimientos' : '/reportes')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700 font-semibold hover:bg-slate-200 cursor-pointer"
                >
                  <CalendarClock className="w-4 h-4 text-amber-600" />
                  Lotes por vencer (≤{diasVencimiento}d): {resumen?.lotesPorVencerCount ?? 0}
                </button>

                <button
                    type="button"
                    onClick={() => navigate('/reportes')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700 font-semibold hover:bg-slate-200 cursor-pointer"
                >
                  <PackageX className="w-4 h-4 text-slate-500" />
                  Sin stock: {resumen?.sinExistenciasCount ?? 0}
                </button>

                {codigoCuenta !== 'TODAS' && (
                    <span className="ml-auto inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-50 text-[#064c32] font-semibold">
                Filtrado por cuenta: {codigoCuenta}
              </span>
                )}
              </div>

              {/* Gráficos y Top Cuentas Contables */}
              <div className="grid grid-cols-1 xl:grid-cols-3 gap-5 items-start">
                <div className="xl:col-span-2 bg-white rounded-2xl p-6 border border-slate-200 shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                    <div>
                      <h3 className="text-lg font-bold text-slate-900">Evolución de Movimientos (S/)</h3>
                      <p className="text-sm text-slate-500">{subtituloGrafico}</p>
                    </div>
                    <span className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-slate-100 text-slate-600">
                  {desde} → {hasta}
                </span>
                  </div>

                  {!hayMovimientosEnGrafico ? (
                      <div className="h-72 flex flex-col items-center justify-center text-center bg-slate-50/70 rounded-xl border border-dashed border-slate-200 p-6">
                        <BarChart3 className="w-10 h-10 text-slate-300 mb-2" />
                        <p className="text-base font-semibold text-slate-700">
                          Sin movimientos valorizados en este filtro
                        </p>
                        <p className="text-sm text-slate-500 mt-1 max-w-md">
                          Prueba ampliando el rango de fechas o registra una Nota de Entrada (NEA) o un despacho PECOSA.
                        </p>
                      </div>
                  ) : (
                      <div className="h-72">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={evolucion}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                            <XAxis dataKey="mes" tick={{ fontSize: 12 }} />
                            <YAxis tick={{ fontSize: 12 }} />
                            <Tooltip formatter={(val) => soles(val)} />
                            <Legend />
                            {tipoMovimiento !== 'SALIDAS' && (
                                <Bar dataKey="ingresos" name="Ingresos (S/)" fill="#064c32" radius={[6, 6, 0, 0]} />
                            )}
                            {tipoMovimiento !== 'ENTRADAS' && (
                                <Bar dataKey="salidas" name="Salidas (S/)" fill="#dc2626" radius={[6, 6, 0, 0]} />
                            )}
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                  )}
                </div>

                <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm">
                  <div className="flex items-center justify-between gap-2 mb-4">
                    <div>
                      <h3 className="text-lg font-bold text-slate-900">Top Cuentas Contables</h3>
                      <p className="text-sm text-slate-500">Haz clic en una cuenta para filtrar</p>
                    </div>
                    {cuentasLista.length > 6 && (
                        <button
                            type="button"
                            onClick={() => setVerTodasCuentas((v) => !v)}
                            className="text-xs font-bold text-[#064c32] hover:underline cursor-pointer"
                        >
                          {verTodasCuentas ? 'Ver Top 6' : `Ver todas (${cuentasLista.length})`}
                        </button>
                    )}
                  </div>

                  {cuentasVisibles.length === 0 ? (
                      <p className="text-sm text-slate-500 py-10 text-center">
                        No hay existencias valorizadas para los filtros aplicados.
                      </p>
                  ) : (
                      <div className="space-y-3">
                        {cuentasVisibles.map((c) => {
                          const total = Number(resumen?.valorizacionTotalPeps || 0);
                          const pct = total > 0 ? (Number(c.valorTotalPeps) / total) * 100 : 0;
                          const seleccionada = codigoCuenta === c.codigoCuenta;

                          return (
                              <button
                                  key={c.codigoCuenta}
                                  type="button"
                                  onClick={() => setCodigoCuenta(seleccionada ? 'TODAS' : c.codigoCuenta)}
                                  className={`w-full text-left p-2.5 rounded-xl transition-colors cursor-pointer ${
                                      seleccionada ? 'bg-emerald-50 ring-1 ring-[#064c32]' : 'hover:bg-slate-50'
                                  }`}
                              >
                                <div className="flex items-center justify-between gap-2 text-sm">
                          <span className="font-semibold text-slate-800 truncate">
                            <span className="font-mono text-[#064c32]">{c.codigoCuenta}</span> · {c.nombreCuenta}
                          </span>
                                  <span className="font-bold text-[#064c32] whitespace-nowrap">
                            {soles(c.valorTotalPeps)}
                          </span>
                                </div>
                                <div className="flex items-center gap-2 mt-1.5">
                                  <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                                    <div
                                        className="h-full bg-[#064c32] rounded-full"
                                        style={{ width: `${Math.max(2, Math.min(100, pct))}%` }}
                                    />
                                  </div>
                                  <span className="text-xs text-slate-500 w-10 text-right">{pct.toFixed(0)}%</span>
                                </div>
                              </button>
                          );
                        })}
                      </div>
                  )}
                </div>
              </div>
            </>
        )}
      </div>
  );
}