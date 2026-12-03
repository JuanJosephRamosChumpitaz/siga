import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
    Activity,
    Search,
    ScanBarcode,
    Printer,
    Package,
    Layers,
    Building2,
    FileSignature,
    History,
    AlertCircle,
    X,
    ArrowDownCircle,
    ArrowUpCircle,
    DollarSign,
} from 'lucide-react';
import { catalogoService } from '../services/catalogoService';
import { trazabilidadService } from '../services/trazabilidadservice';
import { usePaginacion } from '../hooks/usepaginacion';
import Paginacion from '../components/ui/paginacion';

const FMT_NUM = new Intl.NumberFormat('es-PE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
});

function num(v) {
    return FMT_NUM.format(Number(v || 0));
}

function formatearFecha(iso) {
    if (!iso) return '—';
    const f = new Date(iso);
    if (Number.isNaN(f.getTime())) return iso;
    return f.toLocaleDateString('es-PE', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

function formatearFechaHora(iso) {
    if (!iso) return '—';
    const f = new Date(iso);
    if (Number.isNaN(f.getTime())) return iso;
    return f.toLocaleString('es-PE', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });
}

function estadoVencimiento(perecible, fechaVenc) {
    if (!perecible || !fechaVenc) {
        return { texto: 'No perecible', clase: 'bg-slate-100 text-slate-600' };
    }
    const hoy = new Date();
    hoy.setHours(0, 0, 0, 0);
    const vence = new Date(`${fechaVenc}T00:00:00`);
    const diff = Math.ceil((vence - hoy) / (1000 * 60 * 60 * 24));
    if (diff < 0) return { texto: `Vencido (${Math.abs(diff)}d)`, clase: 'bg-red-100 text-red-800' };
    if (diff <= 30) return { texto: `Vence en ${diff}d`, clase: 'bg-amber-100 text-amber-800' };
    return { texto: 'Vigente', clase: 'bg-emerald-100 text-emerald-800' };
}

const BADGE_PECOSA = {
    PENDIENTE_FIRMAS: { texto: 'En firmas', clase: 'bg-amber-100 text-amber-800' },
    APROBADA: { texto: 'Aprobada', clase: 'bg-blue-100 text-blue-800' },
    DESPACHADA: { texto: 'Despachada', clase: 'bg-emerald-100 text-emerald-800' },
    RECHAZADA: { texto: 'Rechazada', clase: 'bg-red-100 text-red-800' },
};

export default function Trazabilidadview() {
    const { idProducto: paramId } = useParams();
    const navigate = useNavigate();

    const [productos, setProductos] = useState([]);
    const [busqueda, setBusqueda] = useState('');
    const [mostrarSugerencias, setMostrarSugerencias] = useState(false);
    const [codigoEscaner, setCodigoEscaner] = useState('');
    const buscadorRef = useRef(null);

    const [traza, setTraza] = useState(null);
    const [tab, setTab] = useState('lotes'); // 'lotes' | 'destinos' | 'timeline'
    const [soloLotesConStock, setSoloLotesConStock] = useState(false);
    const [filtroArea, setFiltroArea] = useState('TODAS');

    const [cargando, setCargando] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        catalogoService
            .listarProductos(false)
            .then((data) => setProductos(data))
            .catch(() => setError('No se pudo cargar el catálogo de bienes.'));
    }, []);

    useEffect(() => {
        const clickFuera = (e) => {
            if (buscadorRef.current && !buscadorRef.current.contains(e.target)) {
                setMostrarSugerencias(false);
            }
        };
        document.addEventListener('mousedown', clickFuera);
        return () => document.removeEventListener('mousedown', clickFuera);
    }, []);

    useEffect(() => {
        if (!paramId) {
            setTraza(null);
            return;
        }
        let cancelado = false;
        setCargando(true);
        setError('');

        trazabilidadService
            .obtenerPorProducto(paramId)
            .then((data) => {
                if (cancelado) return;
                setTraza(data);
                setBusqueda(`${data.codigoInterno || `ID-${data.idProducto}`} — ${data.nombreProducto}`);
                setFiltroArea('TODAS');
            })
            .catch((err) => {
                if (!cancelado) {
                    setTraza(null);
                    setError(err.response?.data?.message || 'No se pudo cargar la trazabilidad del producto.');
                }
            })
            .finally(() => {
                if (!cancelado) setCargando(false);
            });

        return () => {
            cancelado = true;
        };
    }, [paramId]);

    const sugerencias = useMemo(() => {
        const q = busqueda.trim().toLowerCase();
        const filtrados = q
            ? productos.filter(
                (p) =>
                    (p.nombre || '').toLowerCase().includes(q) ||
                    (p.codigoInterno || '').toLowerCase().includes(q) ||
                    (p.codigoBarra || '').toLowerCase().includes(q) ||
                    (p.codigoCuenta || '').toLowerCase().includes(q)
            )
            : productos;
        return filtrados.slice(0, 12);
    }, [productos, busqueda]);

    const lotesFiltrados = useMemo(() => {
        const base = traza?.lotes || [];
        return soloLotesConStock ? base.filter((l) => Number(l.cantidadRestante) > 0) : base;
    }, [traza, soloLotesConStock]);

    const solicitudesFiltradas = useMemo(() => {
        const base = traza?.solicitudes || [];
        if (filtroArea === 'TODAS') return base;
        return base.filter((s) => s.areaDestino === filtroArea);
    }, [traza, filtroArea]);

    const pagLotes = usePaginacion(lotesFiltrados, 10);
    const pagSolicitudes = usePaginacion(solicitudesFiltradas, 10);
    const pagTimeline = usePaginacion(traza?.lineaTiempo || [], 15);

    const seleccionarProducto = (prod) => {
        if (!prod) return;
        setMostrarSugerencias(false);
        pagLotes.reiniciarPagina();
        pagSolicitudes.reiniciarPagina();
        pagTimeline.reiniciarPagina();
        navigate(`/trazabilidad/${prod.idProducto}`);
    };

    const buscarPorCodigo = async (e) => {
        e.preventDefault();
        if (!codigoEscaner.trim()) return;
        setError('');
        setCargando(true);
        try {
            const data = await trazabilidadService.obtenerPorCodigo(codigoEscaner.trim());
            setCodigoEscaner('');
            navigate(`/trazabilidad/${data.idProducto}`);
        } catch (err) {
            setError(err.response?.data?.message || `No existe un producto con el código "${codigoEscaner}".`);
            setCargando(false);
        }
    };

    const imprimirExpediente360 = () => {
        if (!traza) return;
        const escudoIestp = `${window.location.origin}/img/escudo-iestp.png`;

        const filasLotes = traza.lotes
            .map(
                (l) => `
        <tr>
          <td style="text-align:center;">#${l.idLote}</td>
          <td>${l.documentoIngreso} (${l.tipoDocumento})</td>
          <td>${l.proveedor}</td>
          <td style="text-align:center;">${formatearFecha(l.fechaIngreso)}</td>
          <td style="text-align:center;">${l.fechaVencimiento || '—'}</td>
          <td style="text-align:right;">${num(l.cantidadInicial)}</td>
          <td style="text-align:right; font-weight:bold;">${num(l.cantidadRestante)}</td>
          <td style="text-align:right;">S/ ${num(l.costoUnitario)}</td>
        </tr>
      `
            )
            .join('');

        const filasAreas = traza.consumoPorArea
            .map(
                (a) => `
        <tr>
          <td><strong>${a.nombreArea}</strong></td>
          <td style="text-align:center;">${a.cantidadPecosas}</td>
          <td style="text-align:right; font-weight:bold;">${num(a.cantidadTotalRecibida)} ${traza.abreviaturaUnidad || traza.unidadMedida}</td>
          <td style="text-align:right;">S/ ${num(a.valorTotalRecibido)}</td>
          <td style="text-align:center;">${formatearFecha(a.ultimaEntrega)}</td>
        </tr>
      `
            )
            .join('');

        const filasPecosas = traza.solicitudes
            .slice(0, 40)
            .map(
                (s) => `
        <tr>
          <td style="text-align:center;">${s.numeroPecosa}</td>
          <td style="text-align:center;">${formatearFecha(s.fechaEmision)}</td>
          <td>${s.areaDestino}</td>
          <td>${s.solicitanteNombre}</td>
          <td style="text-align:center;">${s.estadoPecosa}</td>
          <td style="text-align:right;">${num(s.cantidadAtendida)}</td>
          <td style="text-align:right;">S/ ${num(s.subtotal)}</td>
        </tr>
      `
            )
            .join('');

        const ventana = window.open('', '_blank', 'width=1020,height=760');
        if (!ventana) return;

        ventana.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Expediente Trazabilidad 360 - ${traza.nombreProducto}</title>
          <style>
            @page { margin: 12mm; }
            body { font-family: Arial, sans-serif; color: #111; font-size: 11px; margin: 0; }
            .top { display: flex; align-items: center; gap: 14px; border-bottom: 2px solid #064c32; padding-bottom: 10px; margin-bottom: 14px; }
            .top img { height: 48px; object-fit: contain; }
            .top h1 { margin: 0; font-size: 15px; color: #064c32; }
            .top p { margin: 2px 0 0; font-size: 11px; color: #444; }
            .ficha { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
            .ficha td { border: 1px solid #333; padding: 5px 8px; }
            .ficha .lbl { font-weight: bold; background: #f3f4f6; width: 140px; }
            .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 14px; }
            .kpi { border: 1px solid #064c32; border-radius: 6px; padding: 8px; text-align: center; background: #f4faf7; }
            .kpi .t { font-size: 9.5px; color: #444; font-weight: bold; }
            .kpi .v { font-size: 14px; font-weight: bold; color: #064c32; margin-top: 3px; }
            h3 { margin: 14px 0 6px; font-size: 12.5px; color: #064c32; border-bottom: 1px solid #ccc; padding-bottom: 3px; }
            table.data { width: 100%; border-collapse: collapse; margin-bottom: 10px; font-size: 10.5px; }
            table.data th, table.data td { border: 1px solid #333; padding: 4px 6px; }
            table.data th { background: #e8f5ee; text-align: center; }
            .pie { margin-top: 14px; font-size: 9px; color: #666; display: flex; justify-content: space-between; }
          </style>
        </head>
        <body>
          <div class="top">
            <img src="${escudoIestp}" alt="Escudo IESTP" onerror="this.style.display='none'" />
            <div>
              <h1>EXPEDIENTE DE TRAZABILIDAD 360° DEL BIEN</h1>
              <p>INSTITUTO DE EDUCACIÓN SUPERIOR TECNOLÓGICO PÚBLICO "CAÑETE" · ALMACÉN CENTRAL SIGA</p>
            </div>
          </div>

          <table class="ficha">
            <tr>
              <td class="lbl">BIEN / ARTÍCULO</td>
              <td><strong>${traza.nombreProducto}</strong></td>
              <td class="lbl">CÓDIGO INTERNO</td>
              <td>${traza.codigoInterno || '—'} ${traza.codigoBarra ? `/ Barras: ${traza.codigoBarra}` : ''}</td>
            </tr>
            <tr>
              <td class="lbl">CUENTA CONTABLE</td>
              <td>${traza.codigoCuenta || '—'} — ${traza.nombreCuenta}</td>
              <td class="lbl">UNIDAD / TIPO</td>
              <td>${traza.unidadMedida} · ${traza.tipoBien || 'CONSUMO'}</td>
            </tr>
            <tr>
              <td class="lbl">MARCA Y SERIE</td>
              <td>${traza.marcaSerie || '—'}</td>
              <td class="lbl">STOCK MÍNIMO</td>
              <td>${num(traza.stockMinimo)} ${traza.unidadMedida}</td>
            </tr>
          </table>

          <div class="kpis">
            <div class="kpi"><div class="t">STOCK ACTUAL</div><div class="v">${num(traza.stockActual)} ${traza.abreviaturaUnidad || ''}</div></div>
            <div class="kpi"><div class="t">VALORIZADO PEPS</div><div class="v">S/ ${num(traza.valorizadoActualPeps)}</div></div>
            <div class="kpi"><div class="t">TOTAL INGRESADO</div><div class="v">${num(traza.totalIngresadoHistorico)}</div></div>
            <div class="kpi"><div class="t">TOTAL DESPACHADO</div><div class="v">${num(traza.totalDespachadoHistorico)}</div></div>
          </div>

          <h3>1. HISTORIAL DE LOTES INGRESADOS (${traza.lotes.length})</h3>
          <table class="data">
            <thead>
              <tr><th>LOTE</th><th>DOCUMENTO</th><th>PROVEEDOR / PROCEDENCIA</th><th>INGRESO</th><th>VENCIMIENTO</th><th>INICIAL</th><th>RESTANTE</th><th>COSTO UNIT.</th></tr>
            </thead>
            <tbody>${filasLotes || '<tr><td colspan="8" style="text-align:center;">Sin lotes registrados</td></tr>'}</tbody>
          </table>

          <h3>2. DESTINO POR ÁREA SOLICITANTE</h3>
          <table class="data">
            <thead>
              <tr><th>ÁREA DESTINO</th><th>PECOSAs</th><th>CANTIDAD RECIBIDA</th><th>VALORIZADO (S/)</th><th>ÚLTIMA ENTREGA</th></tr>
            </thead>
            <tbody>${filasAreas || '<tr><td colspan="5" style="text-align:center;">Aún no registra salidas a áreas</td></tr>'}</tbody>
          </table>

          <h3>3. DETALLE DE SOLICITANTES Y PECOSAs</h3>
          <table class="data">
            <thead>
              <tr><th>PECOSA</th><th>FECHA</th><th>ÁREA</th><th>SOLICITANTE</th><th>ESTADO</th><th>ATENDIDO</th><th>SUBTOTAL</th></tr>
            </thead>
            <tbody>${filasPecosas || '<tr><td colspan="7" style="text-align:center;">Sin pedidos PECOSA registrados</td></tr>'}</tbody>
          </table>

          <div class="pie">
            <span>SIGA · IESTP Cañete · Método PEPS</span>
            <span>Impreso: ${new Date().toLocaleString('es-PE')}</span>
          </div>
          <script>window.onload = function() { window.print(); };</script>
        </body>
      </html>
    `);
        ventana.document.close();
    };

    const stockBajo = traza && Number(traza.stockActual) <= Number(traza.stockMinimo);
    const totalConsumidoAreas = (traza?.consumoPorArea || []).reduce(
        (acc, a) => acc + Number(a.cantidadTotalRecibida || 0),
        0
    );

    return (
        <div className="space-y-6 min-w-0">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                <div className="flex items-start gap-3">
                    <Activity className="w-8 h-8 text-[#064c32] shrink-0 mt-1" />
                    <div>
                        <h2 className="text-3xl font-bold text-[#064c32]">Trazabilidad 360° del Bien</h2>
                        <p className="text-base text-slate-600 mt-0.5">
                            Consulta en una sola ficha stock real, lotes ingresados, áreas destino, solicitantes y línea de tiempo PEPS.
                        </p>
                    </div>
                </div>

                {traza && (
                    <button
                        type="button"
                        onClick={imprimirExpediente360}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#064c32] hover:bg-[#053b27] text-white text-base font-semibold cursor-pointer self-start lg:self-auto"
                    >
                        <Printer className="w-5 h-5" /> Imprimir Expediente 360°
                    </button>
                )}
            </div>

            {/* Buscador predictivo + Escáner USB */}
            <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
                <div ref={buscadorRef} className="lg:col-span-8 relative min-w-0">
                    <label className="block text-sm font-semibold text-slate-700 mb-1">
                        Buscar producto por nombre, código interno o cuenta contable
                    </label>
                    <div className="relative">
                        <Search className="w-5 h-5 text-slate-400 absolute left-3.5 top-3" />
                        <input
                            type="text"
                            placeholder="Ej. lápiz, aceite, papel bond, ART-0101..."
                            value={busqueda}
                            onFocus={() => setMostrarSugerencias(true)}
                            onChange={(e) => {
                                setBusqueda(e.target.value);
                                setMostrarSugerencias(true);
                            }}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                    e.preventDefault();
                                    if (sugerencias.length > 0) seleccionarProducto(sugerencias[0]);
                                }
                            }}
                            className="w-full pl-11 pr-10 py-2.5 rounded-xl border border-slate-300 text-base focus:outline-none focus:ring-2 focus:ring-[#064c32]"
                        />
                        {busqueda && (
                            <button
                                type="button"
                                onClick={() => {
                                    setBusqueda('');
                                    setTraza(null);
                                    navigate('/trazabilidad');
                                }}
                                className="absolute right-3 top-3 text-slate-400 hover:text-slate-600 cursor-pointer"
                                title="Limpiar"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        )}
                    </div>

                    {mostrarSugerencias && (
                        <div className="absolute z-30 left-0 right-0 mt-1.5 bg-white rounded-xl border border-slate-200 shadow-xl max-h-72 overflow-y-auto divide-y divide-slate-100">
                            {sugerencias.length === 0 ? (
                                <div className="p-4 text-sm text-slate-500 text-center">
                                    No se encontraron bienes con "{busqueda}".
                                </div>
                            ) : (
                                sugerencias.map((p) => (
                                    <button
                                        key={p.idProducto}
                                        type="button"
                                        onClick={() => seleccionarProducto(p)}
                                        className="w-full text-left px-4 py-2.5 hover:bg-emerald-50 flex items-center justify-between gap-3 cursor-pointer"
                                    >
                                        <div className="min-w-0">
                                            <div className="font-semibold text-slate-900 truncate">{p.nombre}</div>
                                            <div className="text-xs text-slate-500 truncate">
                                                <span className="font-mono font-bold text-[#064c32]">{p.codigoInterno}</span>
                                                {p.codigoBarra ? ` · Barras: ${p.codigoBarra}` : ''} · Cta. {p.codigoCuenta || '—'}
                                            </div>
                                        </div>
                                        <span className="shrink-0 text-xs font-bold px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700">
                      Stock: {num(p.stockGeneral)} {p.abreviaturaUnidad || ''}
                    </span>
                                    </button>
                                ))
                            )}
                        </div>
                    )}
                </div>

                <form onSubmit={buscarPorCodigo} className="lg:col-span-4 min-w-0">
                    <label className="block text-sm font-semibold text-slate-700 mb-1">
                        Escáner USB (Barras 1D / QR)
                    </label>
                    <div className="flex gap-2">
                        <div className="relative flex-1 min-w-0">
                            <ScanBarcode className="w-5 h-5 text-[#064c32] absolute left-3 top-3" />
                            <input
                                type="text"
                                placeholder="Disparar código..."
                                value={codigoEscaner}
                                onChange={(e) => setCodigoEscaner(e.target.value)}
                                className="w-full pl-10 pr-3 py-2.5 rounded-xl border-2 border-emerald-700/40 bg-white text-base focus:outline-none focus:border-[#064c32]"
                            />
                        </div>
                        <button
                            type="submit"
                            className="shrink-0 px-4 py-2.5 rounded-xl bg-[#064c32] hover:bg-[#053b27] text-white text-sm font-semibold cursor-pointer"
                        >
                            Consultar
                        </button>
                    </div>
                </form>
            </div>

            {error && (
                <div className="flex items-center gap-3 p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-base">
                    <AlertCircle className="w-5 h-5 shrink-0" />
                    <span>{error}</span>
                </div>
            )}

            {cargando ? (
                <div className="bg-white rounded-2xl p-12 border border-slate-200 text-center text-lg text-slate-500">
                    Construyendo expediente 360° del producto...
                </div>
            ) : !traza ? (
                <div className="bg-white rounded-2xl p-12 border border-dashed border-slate-300 text-center space-y-2">
                    <Package className="w-12 h-12 text-slate-300 mx-auto" />
                    <p className="text-lg font-semibold text-slate-700">Selecciona o escanea un bien para ver su trazabilidad</p>
                    <p className="text-sm text-slate-500 max-w-lg mx-auto">
                        Podrás revisar todos sus lotes ingresados, qué áreas lo solicitaron, quién firmó cada PECOSA y su saldo valorizado PEPS.
                    </p>
                </div>
            ) : (
                <div className="space-y-6">
                    {/* Ficha cabecera del bien */}
                    <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-4">
                        <div className="flex flex-wrap items-start justify-between gap-4">
                            <div>
                                <div className="flex flex-wrap items-center gap-2 mb-1">
                  <span className="font-mono text-sm font-bold px-2.5 py-0.5 rounded-lg bg-emerald-50 text-[#064c32]">
                    {traza.codigoInterno || `ID-${traza.idProducto}`}
                  </span>
                                    {traza.codigoBarra && (
                                        <span className="font-mono text-xs px-2.5 py-0.5 rounded-lg bg-slate-100 text-slate-700">
                      Barras: {traza.codigoBarra}
                    </span>
                                    )}
                                    <span
                                        className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${
                                            traza.activo ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-700'
                                        }`}
                                    >
                    {traza.activo ? 'Activo' : 'Inactivo'}
                  </span>
                                    {traza.perecible && (
                                        <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800">
                      Perecible
                    </span>
                                    )}
                                </div>
                                <h3 className="text-2xl font-bold text-slate-900">{traza.nombreProducto}</h3>
                                <p className="text-sm text-slate-600 mt-1">
                                    Cuenta: <strong className="font-mono text-[#064c32]">{traza.codigoCuenta || '—'}</strong> ({traza.nombreCuenta})
                                    {' · '}Unidad: <strong>{traza.unidadMedida}</strong>
                                    {traza.marcaSerie ? ` · Marca/Serie: ${traza.marcaSerie}` : ''}
                                </p>
                            </div>
                        </div>

                        {/* 4 KPIs del producto */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 pt-2">
                            <div className={`rounded-xl p-4 border ${stockBajo ? 'bg-red-50/70 border-red-200' : 'bg-emerald-50/60 border-emerald-200'}`}>
                                <div className="flex items-center justify-between text-xs font-bold uppercase text-slate-600">
                                    <span>Stock Actual</span>
                                    <Package className={`w-4 h-4 ${stockBajo ? 'text-red-600' : 'text-[#064c32]'}`} />
                                </div>
                                <p className={`text-2xl font-bold mt-1.5 ${stockBajo ? 'text-red-700' : 'text-[#064c32]'}`}>
                                    {num(traza.stockActual)} {traza.abreviaturaUnidad || ''}
                                </p>
                                <p className="text-xs text-slate-600 mt-0.5">
                                    Mínimo: {num(traza.stockMinimo)} · {traza.lotesConStock} lote(s) activos
                                </p>
                            </div>

                            <div className="rounded-xl p-4 border border-slate-200 bg-slate-50/70">
                                <div className="flex items-center justify-between text-xs font-bold uppercase text-slate-600">
                                    <span>Valorización PEPS</span>
                                    <DollarSign className="w-4 h-4 text-[#064c32]" />
                                </div>
                                <p className="text-2xl font-bold text-slate-900 mt-1.5">S/ {num(traza.valorizadoActualPeps)}</p>
                                <p className="text-xs text-slate-500 mt-0.5">Precio ref.: S/ {num(traza.precioReferencial)}</p>
                            </div>

                            <div className="rounded-xl p-4 border border-slate-200 bg-slate-50/70">
                                <div className="flex items-center justify-between text-xs font-bold uppercase text-slate-600">
                                    <span>Total Ingresado</span>
                                    <ArrowDownCircle className="w-4 h-4 text-emerald-700" />
                                </div>
                                <p className="text-2xl font-bold text-slate-900 mt-1.5">
                                    {num(traza.totalIngresadoHistorico)} {traza.abreviaturaUnidad || ''}
                                </p>
                                <p className="text-xs text-slate-500 mt-0.5">En {traza.totalLotesRegistrados} lote(s) históricos</p>
                            </div>

                            <div className="rounded-xl p-4 border border-slate-200 bg-slate-50/70">
                                <div className="flex items-center justify-between text-xs font-bold uppercase text-slate-600">
                                    <span>Total Despachado</span>
                                    <ArrowUpCircle className="w-4 h-4 text-red-600" />
                                </div>
                                <p className="text-2xl font-bold text-slate-900 mt-1.5">
                                    {num(traza.totalDespachadoHistorico)} {traza.abreviaturaUnidad || ''}
                                </p>
                                <p className="text-xs text-slate-500 mt-0.5">
                                    En {traza.totalPecosasAtendidas} PECOSA(s) a {traza.consumoPorArea.length} área(s)
                                </p>
                            </div>
                        </div>
                    </div>

                    {/* Mapa rápido: ¿A qué áreas fue este producto? */}
                    <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-4">
                        <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                                <Building2 className="w-5 h-5 text-[#064c32]" />
                                <h3 className="text-lg font-bold text-slate-900">¿A dónde ha ido este bien? (Consumo por Área)</h3>
                            </div>
                            {filtroArea !== 'TODAS' && (
                                <button
                                    type="button"
                                    onClick={() => setFiltroArea('TODAS')}
                                    className="text-xs font-bold text-[#064c32] hover:underline cursor-pointer"
                                >
                                    Quitar filtro ({filtroArea})
                                </button>
                            )}
                        </div>

                        {traza.consumoPorArea.length === 0 ? (
                            <p className="text-sm text-slate-500 py-3">
                                Este producto aún no ha sido despachado mediante PECOSA a ninguna área.
                            </p>
                        ) : (
                            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                                {traza.consumoPorArea.map((a) => {
                                    const pct =
                                        totalConsumidoAreas > 0
                                            ? (Number(a.cantidadTotalRecibida) / totalConsumidoAreas) * 100
                                            : 0;
                                    const activa = filtroArea === a.nombreArea;

                                    return (
                                        <button
                                            key={a.idArea}
                                            type="button"
                                            onClick={() => {
                                                setFiltroArea(activa ? 'TODAS' : a.nombreArea);
                                                setTab('destinos');
                                                pagSolicitudes.reiniciarPagina();
                                            }}
                                            className={`text-left p-4 rounded-xl border transition-all cursor-pointer ${
                                                activa
                                                    ? 'border-[#064c32] bg-emerald-50/70'
                                                    : 'border-slate-200 hover:border-emerald-300 bg-slate-50/50'
                                            }`}
                                        >
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="font-bold text-slate-900 truncate">{a.nombreArea}</span>
                                                <span className="text-sm font-bold text-[#064c32] whitespace-nowrap">
                          {num(a.cantidadTotalRecibida)} {traza.abreviaturaUnidad || ''}
                        </span>
                                            </div>
                                            <div className="flex items-center gap-2 mt-2">
                                                <div className="flex-1 h-2 bg-slate-200 rounded-full overflow-hidden">
                                                    <div
                                                        className="h-full bg-[#064c32] rounded-full"
                                                        style={{ width: `${Math.max(4, Math.min(100, pct))}%` }}
                                                    />
                                                </div>
                                                <span className="text-xs font-semibold text-slate-600">{pct.toFixed(0)}%</span>
                                            </div>
                                            <div className="flex justify-between text-xs text-slate-500 mt-2">
                                                <span>{a.cantidadPecosas} PECOSA(s) · S/ {num(a.valorTotalRecibido)}</span>
                                                <span>Últ.: {formatearFecha(a.ultimaEntrega)}</span>
                                            </div>
                                        </button>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    {/* Pestañas de detalle paginado */}
                    <div className="flex flex-wrap gap-3 border-b border-slate-200 pb-3">
                        <button
                            type="button"
                            onClick={() => setTab('lotes')}
                            className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-base font-semibold cursor-pointer ${
                                tab === 'lotes'
                                    ? 'bg-[#064c32] text-white'
                                    : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-100'
                            }`}
                        >
                            <Layers className="w-5 h-5" />
                            Lotes Ingresados ({traza.lotes.length})
                        </button>

                        <button
                            type="button"
                            onClick={() => setTab('destinos')}
                            className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-base font-semibold cursor-pointer ${
                                tab === 'destinos'
                                    ? 'bg-[#064c32] text-white'
                                    : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-100'
                            }`}
                        >
                            <FileSignature className="w-5 h-5" />
                            Quién lo Pidió / PECOSAs ({traza.solicitudes.length})
                        </button>

                        <button
                            type="button"
                            onClick={() => setTab('timeline')}
                            className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-base font-semibold cursor-pointer ${
                                tab === 'timeline'
                                    ? 'bg-[#064c32] text-white'
                                    : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-100'
                            }`}
                        >
                            <History className="w-5 h-5" />
                            Línea de Tiempo Kardex ({traza.lineaTiempo.length})
                        </button>
                    </div>

                    {/* TAB 1: LOTES INGRESADOS */}
                    {tab === 'lotes' && (
                        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col">
                            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
                <span className="text-sm font-semibold text-slate-700">
                  Lotes registrados (ordenados del ingreso más reciente al más antiguo)
                </span>
                                <label className="flex items-center gap-2 text-sm font-medium text-slate-700 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={soloLotesConStock}
                                        onChange={(e) => {
                                            setSoloLotesConStock(e.target.checked);
                                            pagLotes.reiniciarPagina();
                                        }}
                                        className="w-4 h-4 accent-[#064c32]"
                                    />
                                    Solo con stock disponible
                                </label>
                            </div>
                            <div className="overflow-x-auto">
                                <table className="w-full text-left border-collapse text-base">
                                    <thead>
                                    <tr className="bg-[#064c32] text-white text-xs uppercase">
                                        <th className="py-3.5 px-4">Lote</th>
                                        <th className="py-3.5 px-4">Documento / Tipo</th>
                                        <th className="py-3.5 px-4">Proveedor / Procedencia</th>
                                        <th className="py-3.5 px-4">Ingreso</th>
                                        <th className="py-3.5 px-4">Vencimiento</th>
                                        <th className="py-3.5 px-4 text-right">Restante / Inicial</th>
                                        <th className="py-3.5 px-4 text-right">Costo Unit.</th>
                                        <th className="py-3.5 px-4 text-right">Saldo (S/)</th>
                                    </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-200">
                                    {pagLotes.itemsPaginados.length === 0 ? (
                                        <tr>
                                            <td colSpan={8} className="py-8 text-center text-slate-500">
                                                No hay lotes para mostrar con este filtro.
                                            </td>
                                        </tr>
                                    ) : (
                                        pagLotes.itemsPaginados.map((l) => {
                                            const badge = estadoVencimiento(traza.perecible, l.fechaVencimiento);
                                            return (
                                                <tr key={l.idLote} className="hover:bg-slate-50">
                                                    <td className="py-3.5 px-4 font-mono font-bold text-[#064c32]">#{l.idLote}</td>
                                                    <td className="py-3.5 px-4">
                                                        <div className="font-mono text-sm font-bold">{l.documentoIngreso}</div>
                                                        <div className="text-xs text-slate-500">{l.tipoDocumento}</div>
                                                    </td>
                                                    <td className="py-3.5 px-4 font-medium">{l.proveedor}</td>
                                                    <td className="py-3.5 px-4 text-sm whitespace-nowrap">{formatearFechaHora(l.fechaIngreso)}</td>
                                                    <td className="py-3.5 px-4 whitespace-nowrap">
                                                        <div className="text-sm">{l.fechaVencimiento || '—'}</div>
                                                        <span className={`inline-block mt-0.5 px-2 py-0.5 rounded-full text-xs font-semibold ${badge.clase}`}>
                                {badge.texto}
                              </span>
                                                    </td>
                                                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                                                        <span className="font-bold">{num(l.cantidadRestante)}</span>
                                                        <span className="text-slate-400"> / {num(l.cantidadInicial)}</span>
                                                    </td>
                                                    <td className="py-3.5 px-4 text-right whitespace-nowrap">S/ {num(l.costoUnitario)}</td>
                                                    <td className="py-3.5 px-4 text-right font-bold text-[#064c32] whitespace-nowrap">
                                                        S/ {num(l.valorizadoRestante)}
                                                    </td>
                                                </tr>
                                            );
                                        })
                                    )}
                                    </tbody>
                                </table>
                            </div>
                            <Paginacion
                                paginaActual={pagLotes.paginaActual}
                                totalPaginas={pagLotes.totalPaginas}
                                totalRegistros={pagLotes.totalRegistros}
                                porPagina={pagLotes.porPagina}
                                desde={pagLotes.desde}
                                hasta={pagLotes.hasta}
                                onCambiarPagina={pagLotes.irAPagina}
                                onCambiarPorPagina={pagLotes.cambiarPorPagina}
                            />
                        </div>
                    )}

                    {/* TAB 2: SOLICITANTES Y PECOSAS */}
                    {tab === 'destinos' && (
                        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col">
                            <div className="overflow-x-auto">
                                <table className="w-full text-left border-collapse text-base">
                                    <thead>
                                    <tr className="bg-[#064c32] text-white text-xs uppercase">
                                        <th className="py-3.5 px-4">PECOSA / Fecha</th>
                                        <th className="py-3.5 px-4">Área Destino</th>
                                        <th className="py-3.5 px-4">Solicitante / Despachó</th>
                                        <th className="py-3.5 px-4">Estado</th>
                                        <th className="py-3.5 px-4 text-right">Solicitado</th>
                                        <th className="py-3.5 px-4 text-right">Atendido (Lote)</th>
                                        <th className="py-3.5 px-4 text-right">Subtotal (S/)</th>
                                    </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-200">
                                    {pagSolicitudes.itemsPaginados.length === 0 ? (
                                        <tr>
                                            <td colSpan={7} className="py-8 text-center text-slate-500">
                                                Este bien no registra solicitudes PECOSA {filtroArea !== 'TODAS' ? `para ${filtroArea}` : ''}.
                                            </td>
                                        </tr>
                                    ) : (
                                        pagSolicitudes.itemsPaginados.map((s, idx) => {
                                            const badge = BADGE_PECOSA[s.estadoPecosa] || {
                                                texto: s.estadoPecosa,
                                                clase: 'bg-slate-100 text-slate-700',
                                            };
                                            return (
                                                <tr key={`${s.idPecosa}-${s.idLoteConsumido || idx}-${idx}`} className="hover:bg-slate-50">
                                                    <td className="py-3.5 px-4 whitespace-nowrap">
                                                        <div className="font-mono font-bold text-[#064c32]">{s.numeroPecosa}</div>
                                                        <div className="text-xs text-slate-500">{formatearFechaHora(s.fechaEmision)}</div>
                                                    </td>
                                                    <td className="py-3.5 px-4 font-semibold">{s.areaDestino}</td>
                                                    <td className="py-3.5 px-4">
                                                        <div className="font-medium text-slate-900">{s.solicitanteNombre}</div>
                                                        <div className="text-xs text-slate-500">
                                                            Almacén: {s.almacenistaNombre || 'Pendiente'}
                                                        </div>
                                                    </td>
                                                    <td className="py-3.5 px-4">
                              <span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${badge.clase}`}>
                                {badge.texto}
                              </span>
                                                    </td>
                                                    <td className="py-3.5 px-4 text-right">
                                                        {Number(s.cantidadSolicitada) > 0 ? num(s.cantidadSolicitada) : '—'}
                                                    </td>
                                                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                                                        <span className="font-bold">{num(s.cantidadAtendida)}</span>
                                                        {s.idLoteConsumido && (
                                                            <span className="block text-xs text-slate-500 font-mono">
                                  Lote #{s.idLoteConsumido} (S/ {num(s.precioUnitarioHistorico)})
                                </span>
                                                        )}
                                                    </td>
                                                    <td className="py-3.5 px-4 text-right font-bold text-[#064c32] whitespace-nowrap">
                                                        S/ {num(s.subtotal)}
                                                    </td>
                                                </tr>
                                            );
                                        })
                                    )}
                                    </tbody>
                                </table>
                            </div>
                            <Paginacion
                                paginaActual={pagSolicitudes.paginaActual}
                                totalPaginas={pagSolicitudes.totalPaginas}
                                totalRegistros={pagSolicitudes.totalRegistros}
                                porPagina={pagSolicitudes.porPagina}
                                desde={pagSolicitudes.desde}
                                hasta={pagSolicitudes.hasta}
                                onCambiarPagina={pagSolicitudes.irAPagina}
                                onCambiarPorPagina={pagSolicitudes.cambiarPorPagina}
                            />
                        </div>
                    )}

                    {/* TAB 3: LÍNEA DE TIEMPO KARDEX */}
                    {tab === 'timeline' && (
                        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col">
                            <div className="overflow-x-auto">
                                <table className="w-full text-left border-collapse text-base">
                                    <thead>
                                    <tr className="bg-[#064c32] text-white text-xs uppercase">
                                        <th className="py-3.5 px-4">Fecha y Hora</th>
                                        <th className="py-3.5 px-4">Documento / Tipo</th>
                                        <th className="py-3.5 px-4">Origen / Destino</th>
                                        <th className="py-3.5 px-4">Responsable</th>
                                        <th className="py-3.5 px-4 text-right">Entrada</th>
                                        <th className="py-3.5 px-4 text-right">Salida</th>
                                        <th className="py-3.5 px-4 text-right">Saldo Cant.</th>
                                        <th className="py-3.5 px-4 text-right">Saldo PEPS (S/)</th>
                                    </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-200">
                                    {pagTimeline.itemsPaginados.length === 0 ? (
                                        <tr>
                                            <td colSpan={8} className="py-8 text-center text-slate-500">
                                                No hay movimientos en el Kardex para este bien.
                                            </td>
                                        </tr>
                                    ) : (
                                        pagTimeline.itemsPaginados.map((m) => (
                                            <tr key={m.idMovimiento} className="hover:bg-slate-50">
                                                <td className="py-3.5 px-4 text-sm whitespace-nowrap">{formatearFechaHora(m.fecha)}</td>
                                                <td className="py-3.5 px-4 whitespace-nowrap">
                                                    <div className="font-mono font-bold text-[#064c32]">{m.documentoReferencia}</div>
                                                    <div className="text-xs text-slate-500">
                                                        {m.tipoMovimiento} {m.idLote ? `· Lote #${m.idLote}` : ''}
                                                    </div>
                                                </td>
                                                <td className="py-3.5 px-4 font-medium">{m.origenDestino}</td>
                                                <td className="py-3.5 px-4 text-sm text-slate-700">{m.responsable}</td>
                                                <td className="py-3.5 px-4 text-right text-emerald-700 font-bold">
                                                    {Number(m.cantidadEntrada) > 0 ? `+${num(m.cantidadEntrada)}` : '—'}
                                                </td>
                                                <td className="py-3.5 px-4 text-right text-red-700 font-bold">
                                                    {Number(m.cantidadSalida) > 0 ? `-${num(m.cantidadSalida)}` : '—'}
                                                </td>
                                                <td className="py-3.5 px-4 text-right font-bold">{num(m.saldoCantidad)}</td>
                                                <td className="py-3.5 px-4 text-right font-bold text-[#064c32]">
                                                    S/ {num(m.saldoValorizado)}
                                                </td>
                                            </tr>
                                        ))
                                    )}
                                    </tbody>
                                </table>
                            </div>
                            <Paginacion
                                paginaActual={pagTimeline.paginaActual}
                                totalPaginas={pagTimeline.totalPaginas}
                                totalRegistros={pagTimeline.totalRegistros}
                                porPagina={pagTimeline.porPagina}
                                desde={pagTimeline.desde}
                                hasta={pagTimeline.hasta}
                                onCambiarPagina={pagTimeline.irAPagina}
                                onCambiarPorPagina={pagTimeline.cambiarPorPagina}
                            />
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}