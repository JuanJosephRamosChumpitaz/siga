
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
  PenTool,
  Search,
  ArrowRight,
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
import { pecosaService } from '../services/pecosaService';
import { catalogoService } from '../services/catalogoService';
import { perfilService } from '../services/perfilservice';
import MiFirmaModal from '../components/modals/mifirmamodal';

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

  if (preset === 'hoy') return { desde: hasta, hasta };
  if (preset === 'semana') {
    const inicio = new Date(hoy);
    inicio.setDate(hoy.getDate() - 6);
    return { desde: aFechaLocal(inicio), hasta };
  }
  if (preset === 'mes') {
    return { desde: aFechaLocal(new Date(hoy.getFullYear(), hoy.getMonth(), 1)), hasta };
  }
  if (preset === 'trimestre') {
    return { desde: aFechaLocal(new Date(hoy.getFullYear(), hoy.getMonth() - 2, 1)), hasta };
  }
  if (preset === 'anio') {
    return { desde: aFechaLocal(new Date(hoy.getFullYear(), 0, 1)), hasta };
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

const BADGE_PECOSA = {
  PENDIENTE_FIRMAS: { texto: 'En firmas', clase: 'bg-amber-100 text-amber-800' },
  APROBADA: { texto: 'Aprobada', clase: 'bg-blue-100 text-blue-800' },
  DESPACHADA: { texto: 'Despachada', clase: 'bg-emerald-100 text-emerald-800' },
  RECHAZADA: { texto: 'Rechazada', clase: 'bg-red-100 text-red-800' },
};

export default function DashboardView() {
  const { usuario } = useAuth();
  const navigate = useNavigate();

  const rolInicial = (usuario?.rol || 'SOLICITANTE').toUpperCase();
  const esSolicitanteInicial = rolInicial === 'SOLICITANTE';

  const rangoInicial = useMemo(() => calcularRangoPreset('mes'), []);
  const [preset, setPreset] = useState('mes');
  const [desde, setDesde] = useState(rangoInicial.desde);
  const [hasta, setHasta] = useState(rangoInicial.hasta);
  const [codigoCuenta, setCodigoCuenta] = useState('TODAS');
  const [tipoMovimiento, setTipoMovimiento] = useState('TODOS');
  const [diasVencimiento, setDiasVencimiento] = useState(30);
  const [verTodasCuentas, setVerTodasCuentas] = useState(false);

  // Datos exclusivos para el panel amigable del Solicitante + firma
  const [miFirma, setMiFirma] = useState(null);
  const [modalFirmaAbierto, setModalFirmaAbierto] = useState(false);
  const [misPecosas, setMisPecosas] = useState([]);
  const [catalogoRapido, setCatalogoRapido] = useState([]);
  const [busquedaRapida, setBusquedaRapida] = useState('');

  const [resumen, setResumen] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    perfilService
        .obtenerMiFirma()
        .then((data) => setMiFirma(data))
        .catch(() => {});

    if (esSolicitanteInicial) {
      Promise.all([pecosaService.listar(), catalogoService.listarProductos(true)])
          .then(([pecs, prods]) => {
            setMisPecosas(pecs);
            setCatalogoRapido(prods);
          })
          .catch(() => {});
    }
  }, [esSolicitanteInicial]);

  useEffect(() => {
    let cancelado = false;
    setCargando(true);
    setError('');

    reporteService
        .obtenerDashboard({
          desde,
          hasta,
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
  }, [desde, hasta, codigoCuenta, tipoMovimiento, diasVencimiento]);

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
    setCodigoCuenta('TODAS');
    setTipoMovimiento('TODOS');
    setDiasVencimiento(30);
  };

  const rol = (resumen?.rol || rolInicial).toUpperCase();
  const esSolicitante = rol === 'SOLICITANTE';
  const gestionaAlmacen = rol === 'ADMIN' || rol === 'ALMACENERO';
  const esAbastecimiento = rol === 'ABASTECIMIENTO';

  const hayFiltrosActivos =
      preset !== 'mes' ||
      codigoCuenta !== 'TODAS' ||
      tipoMovimiento !== 'TODOS' ||
      diasVencimiento !== 30;

  const evolucion = resumen?.evolucionMensual || [];
  const hayMovimientosEnGrafico = evolucion.some(
      (item) => Number(item.ingresos || 0) > 0 || Number(item.salidas || 0) > 0
  );

  const cuentasLista = resumen?.distribucionCuentas || [];
  const cuentasVisibles = verTodasCuentas ? cuentasLista : cuentasLista.slice(0, 6);

  const catalogoVisibleSolicitante = useMemo(() => {
    const q = busquedaRapida.trim().toLowerCase();
    const filtrados = catalogoRapido.filter((p) => {
      if (!q) return Number(p.stockGeneral || 0) > 0;
      return (
          (p.nombre || '').toLowerCase().includes(q) ||
          (p.codigoInterno || '').toLowerCase().includes(q) ||
          (p.nombreCategoria || '').toLowerCase().includes(q)
      );
    });
    return filtrados.slice(0, 7);
  }, [catalogoRapido, busquedaRapida]);

  const subtituloGrafico =
      resumen?.granularidad === 'HORA'
          ? 'Distribución por hora del día seleccionado'
          : resumen?.granularidad === 'DIA'
              ? 'Movimientos diarios en el período seleccionado'
              : 'Evolución mensual en el período seleccionado';

  return (
      <div className="space-y-5 min-w-0">
        {/* Cabecera adaptada al rol */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h2 className="text-3xl font-bold text-[#064c32]">
              {esSolicitante
                  ? `Panel de Área — ${resumen?.nombreArea || usuario?.nombreArea}`
                  : 'Panel Principal'}
            </h2>
            <p className="text-base text-slate-600 mt-0.5">
              {esSolicitante
                  ? 'Consulta el catálogo disponible, solicita tus PECOSAs y gestiona tu firma digital.'
                  : esAbastecimiento
                      ? 'Control de compras, stock crítico y aprobación de PECOSAs · IESTP Cañete.'
                      : 'Resumen valorizado PEPS del Almacén Central · IESTP Cañete.'}
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <button
                type="button"
                onClick={() => setModalFirmaAbierto(true)}
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-base font-semibold cursor-pointer ${
                    miFirma?.tieneFirma
                        ? 'bg-emerald-50 border border-emerald-300 text-[#064c32] hover:bg-emerald-100'
                        : 'bg-amber-100 border border-amber-300 text-amber-900 hover:bg-amber-200'
                }`}
            >
              <PenTool className="w-5 h-5" />
              {miFirma?.tieneFirma ? 'Mi Firma' : 'Subir Mi Firma'}
            </button>

            {esSolicitante ? (
                <button
                    type="button"
                    onClick={() => navigate('/solicitudes', { state: { tabInicial: 'nueva' } })}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#064c32] hover:bg-[#053b27] text-white text-base font-semibold cursor-pointer"
                >
                  <Plus className="w-5 h-5" /> Nueva Solicitud PECOSA
                </button>
            ) : (
                <>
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
                    {esAbastecimiento
                        ? `Por Firmar (${resumen?.pecosasPendientesAccion ?? 0})`
                        : `Por Firmar / Despachar (${resumen?.pecosasPendientesAccion ?? 0})`}
                  </button>
                </>
            )}
          </div>
        </div>

        {/* Barra de filtros solo para perfiles de Almacén / Admin / Abastecimiento */}
        {!esSolicitante && (
            <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-sm font-bold text-slate-700">
                  <SlidersHorizontal className="w-4 h-4 text-[#064c32]" />
                  <span>Filtros</span>
                </div>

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

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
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
              </div>
            </div>
        )}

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
            /* VISTA DEDICADA PARA SOLICITANTES DE ÁREA */
            <div className="space-y-5">
              {miFirma && !miFirma.tieneFirma && (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-sm">
                    <div className="flex items-center gap-2.5">
                      <PenTool className="w-5 h-5 text-amber-700 shrink-0" />
                      <span>
                  <strong>Registra tu firma digital en imagen</strong> para que se estampe automáticamente en tus PECOSAs sin tener que imprimir y firmar manualmente cada vez.
                </span>
                    </div>
                    <button
                        type="button"
                        onClick={() => setModalFirmaAbierto(true)}
                        className="shrink-0 px-4 py-2 rounded-xl bg-amber-700 hover:bg-amber-800 text-white font-semibold cursor-pointer"
                    >
                      Registrar Firma
                    </button>
                  </div>
              )}

              {/* 3 KPIs claros */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <button
                    type="button"
                    onClick={() => navigate('/solicitudes')}
                    className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm text-left hover:border-[#064c32] transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase text-slate-500">PECOSAs en Proceso</span>
                    <FileSignature className="w-6 h-6 text-amber-600" />
                  </div>
                  <p className="text-3xl font-bold text-slate-900 mt-2">{resumen?.pecosasEnProcesoTotal ?? 0}</p>
                  <p className="text-sm text-[#064c32] font-semibold mt-1">Ver estado de firmas →</p>
                </button>

                <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase text-slate-500">PECOSAs Despachadas (Mes)</span>
                    <CheckCircle2 className="w-6 h-6 text-emerald-700" />
                  </div>
                  <p className="text-3xl font-bold text-[#064c32] mt-2">{resumen?.pecosasDespachadasPeriodo ?? 0}</p>
                  <p className="text-sm text-slate-500 mt-1">Entregadas por Almacén</p>
                </div>

                <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase text-slate-500">Bienes Activos en Almacén</span>
                    <Package className="w-6 h-6 text-[#064c32]" />
                  </div>
                  <p className="text-3xl font-bold text-slate-900 mt-2">{resumen?.totalProductosActivos ?? 0}</p>
                  <p className="text-sm text-slate-500 mt-1">Disponibles en catálogo</p>
                </div>
              </div>

              {/* Panel práctico: Mis últimas PECOSAs + Buscador rápido del catálogo */}
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 items-start">
                <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                    <h3 className="text-lg font-bold text-slate-900">Últimas PECOSAs de {resumen?.nombreArea || usuario?.nombreArea}</h3>
                    <button
                        type="button"
                        onClick={() => navigate('/solicitudes')}
                        className="inline-flex items-center gap-1 text-sm font-semibold text-[#064c32] hover:underline cursor-pointer"
                    >
                      Ver todas <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="divide-y divide-slate-200">
                    {misPecosas.length === 0 ? (
                        <div className="p-8 text-center text-slate-500">
                          Todavía no has emitido solicitudes PECOSA.
                        </div>
                    ) : (
                        misPecosas.slice(0, 5).map((p) => {
                          const badge = BADGE_PECOSA[p.estado] || { texto: p.estado, clase: 'bg-slate-100 text-slate-700' };
                          const firmadas = p.firmas.filter((f) => f.estado === 'FIRMADO').length;
                          return (
                              <div
                                  key={p.idPecosa}
                                  onClick={() => navigate('/solicitudes')}
                                  className="p-4 hover:bg-slate-50 flex items-center justify-between gap-3 cursor-pointer"
                              >
                                <div>
                                  <div className="font-mono font-bold text-[#064c32]">{p.numeroPecosa}</div>
                                  <div className="text-xs text-slate-500 mt-0.5">
                                    {p.detalles.length} bien(es) · {firmadas} de 4 firmas completas
                                  </div>
                                </div>
                                <span className={`px-3 py-1 rounded-full text-xs font-semibold ${badge.clase}`}>
                          {badge.texto}
                        </span>
                              </div>
                          );
                        })
                    )}
                  </div>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                  <div className="p-5 border-b border-slate-200 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-lg font-bold text-slate-900">Consulta Rápida de Stock</h3>
                      <button
                          type="button"
                          onClick={() => navigate('/solicitudes', { state: { tabInicial: 'nueva' } })}
                          className="text-sm font-semibold text-[#064c32] hover:underline cursor-pointer"
                      >
                        Pedir bienes →
                      </button>
                    </div>
                    <div className="relative">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                      <input
                          type="text"
                          placeholder="Escribe para ver si hay stock (ej. papel, lapicero, tinta)..."
                          value={busquedaRapida}
                          onChange={(e) => setBusquedaRapida(e.target.value)}
                          className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#064c32]"
                      />
                    </div>
                  </div>
                  <div className="divide-y divide-slate-200">
                    {catalogoVisibleSolicitante.length === 0 ? (
                        <div className="p-6 text-center text-sm text-slate-500">
                          No se encontraron bienes con "{busquedaRapida}".
                        </div>
                    ) : (
                        catalogoVisibleSolicitante.map((p) => {
                          const stockNum = Number(p.stockGeneral || 0);
                          return (
                              <div key={p.idProducto} className="px-5 py-3 flex items-center justify-between gap-3">
                                <div className="min-w-0">
                                  <div className="font-semibold text-sm text-slate-900 truncate">{p.nombre}</div>
                                  <div className="text-xs text-slate-500">
                                    {p.codigoInterno} · {p.nombreUnidad}
                                  </div>
                                </div>
                                <span
                                    className={`px-2.5 py-1 rounded-lg text-xs font-bold shrink-0 ${
                                        stockNum > 0 ? 'bg-emerald-50 text-[#064c32]' : 'bg-red-50 text-red-700'
                                    }`}
                                >
                          {stockNum > 0 ? `${stockNum.toFixed(2)} ${p.abreviaturaUnidad || ''}` : 'Agotado'}
                        </span>
                              </div>
                          );
                        })
                    )}
                  </div>
                </div>
              </div>
            </div>
        ) : (
            /* VISTA DE ALMACÉN / ADMIN / ABASTECIMIENTO */
            <>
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
                    onClick={() => navigate('/reportes', { state: { tipoInicial: 'critico' } })}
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
                    onClick={() => navigate('/reportes', { state: { tipoInicial: 'critico' } })}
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

        {/* Modal de Firma Digital */}
        <MiFirmaModal
            abierto={modalFirmaAbierto}
            onCerrar={() => setModalFirmaAbierto(false)}
            onActualizada={(nueva) => setMiFirma(nueva)}
        />
      </div>
  );
}
