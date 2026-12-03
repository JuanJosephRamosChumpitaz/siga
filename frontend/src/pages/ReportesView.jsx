
import { useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  ShoppingBag,
  BarChart3,
  BookOpen,
  Building2,
  AlertTriangle,
  Printer,
  Download,
  AlertCircle,
  Search,
} from 'lucide-react';
import { reporteService } from '../services/reporteService';
import { catalogoService } from '../services/catalogoService';
import { usePaginacion } from '../hooks/usepaginacion';
import Paginacion from '../components/ui/paginacion';

const FMT_NUM = new Intl.NumberFormat('es-PE', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function num(v) {
  return FMT_NUM.format(Number(v || 0));
}

function aFechaLocal(date) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function formatearFechaCorta(iso) {
  if (!iso) return '—';
  const f = new Date(iso);
  if (Number.isNaN(f.getTime())) return iso;
  return `${f.getDate()}/${String(f.getMonth() + 1).padStart(2, '0')}/${f.getFullYear()}`;
}

function textoRangoTitulo(desde, hasta) {
  const meses = [
    'ENERO', 'FEBRERO', 'MARZO', 'ABRIL', 'MAYO', 'JUNIO',
    'JULIO', 'AGOSTO', 'SETIEMBRE', 'OCTUBRE', 'NOVIEMBRE', 'DICIEMBRE',
  ];
  if (desde && hasta) {
    const [a1, m1, d1] = desde.split('-').map(Number);
    const [a2, m2, d2] = hasta.split('-').map(Number);
    if (a1 === a2 && m1 === m2) {
      return `DE ${String(d1).padStart(2, '0')} AL ${String(d2).padStart(2, '0')} DE ${meses[m1 - 1]} - ${a1}`;
    }
    return `DEL ${String(d1).padStart(2, '0')}/${String(m1).padStart(2, '0')}/${a1} AL ${String(d2).padStart(2, '0')}/${String(m2).padStart(2, '0')}/${a2}`;
  }
  return `HISTÓRICO GENERAL - ${new Date().getFullYear()}`;
}

export default function ReportesView() {
  const location = useLocation();

  const [tipoReporte, setTipoReporte] = useState(
      () => location.state?.tipoInicial || 'compras'
  );

  const [compras, setCompras] = useState([]);
  const [inventario, setInventario] = useState([]);
  const [cuentas, setCuentas] = useState([]);
  const [consumoAreas, setConsumoAreas] = useState([]);
  const [proveedores, setProveedores] = useState([]);

  const hoy = useMemo(() => new Date(), []);
  const [desde, setDesde] = useState(() => aFechaLocal(new Date(hoy.getFullYear(), hoy.getMonth(), 1)));
  const [hasta, setHasta] = useState(() => aFechaLocal(hoy));
  const [idProveedor, setIdProveedor] = useState('');
  const [busqueda, setBusqueda] = useState('');

  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    catalogoService
        .listarProveedores(false)
        .then((data) => setProveedores(data))
        .catch(() => {});
  }, []);

  useEffect(() => {
    let cancelado = false;
    setCargando(true);
    setError('');

    Promise.all([
      reporteService.comprasEfectuadas(desde, hasta, idProveedor || null),
      reporteService.inventarioValorizado(),
      reporteService.resumenCuentas(),
      reporteService.consumoAreas(desde, hasta),
    ])
        .then(([compData, invData, ctaData, areaData]) => {
          if (cancelado) return;
          setCompras(compData);
          setInventario(invData);
          setCuentas(ctaData);
          setConsumoAreas(areaData);
        })
        .catch((err) => {
          if (!cancelado) {
            setError(err.response?.data?.message || 'No se pudieron generar los reportes.');
          }
        })
        .finally(() => {
          if (!cancelado) setCargando(false);
        });

    return () => {
      cancelado = true;
    };
  }, [desde, hasta, idProveedor]);

  const comprasFiltradas = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    if (!q) return compras;
    return compras.filter(
        (c) =>
            (c.articulo || '').toLowerCase().includes(q) ||
            (c.proveedor || '').toLowerCase().includes(q) ||
            (c.ordenCompra || '').toLowerCase().includes(q) ||
            (c.calendario || '').toLowerCase().includes(q)
    );
  }, [compras, busqueda]);

  const totalCompras = useMemo(
      () => comprasFiltradas.reduce((acc, c) => acc + Number(c.subtotal || 0), 0),
      [comprasFiltradas]
  );

  const totalValorizado = useMemo(
      () => inventario.reduce((acc, i) => acc + Number(i.valorTotalPeps || 0), 0),
      [inventario]
  );

  const stockCritico = useMemo(
      () => inventario.filter((i) => Number(i.stockGeneral) <= Number(i.stockMinimo)),
      [inventario]
  );

  const inventarioFiltrado = useMemo(() => {
    const base = tipoReporte === 'critico' ? stockCritico : inventario;
    const q = busqueda.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
        (i) =>
            (i.nombreProducto || '').toLowerCase().includes(q) ||
            (i.codigoInterno || '').toLowerCase().includes(q) ||
            (i.codigoCuenta || '').toLowerCase().includes(q)
    );
  }, [inventario, stockCritico, tipoReporte, busqueda]);

  const datosActivos =
      tipoReporte === 'compras'
          ? comprasFiltradas
          : tipoReporte === 'valorizado' || tipoReporte === 'critico'
              ? inventarioFiltrado
              : tipoReporte === 'cuentas'
                  ? cuentas
                  : consumoAreas;

  const pag = usePaginacion(datosActivos, 15);

  const cambiarTipoReporte = (nuevoTipo) => {
    setTipoReporte(nuevoTipo);
    setBusqueda('');
    pag.reiniciarPagina();
  };

  // Identifica la última fila de cada grupo de Orden de Compra para mostrar el TOTAL agrupado
  const esUltimaFilaDeGrupo = (lista, idx) => {
    const actual = lista[idx];
    const siguiente = lista[idx + 1];
    return !siguiente || siguiente.grupoOrden !== actual.grupoOrden;
  };

  // --- IMPRESIÓN OFICIAL A4 (Formato Compras Efectuadas + Otros Reportes con Logo) ---
  const imprimirReporteOficial = () => {
    const logoUrl = `${window.location.origin}/img/escudo-iestp.png`;

    if (tipoReporte === 'compras') {
      // Construir filas agrupando la columna TOTAL con rowspan por Orden de Compra (igual al formato impreso)
      const grupos = [];
      comprasFiltradas.forEach((item) => {
        const ultimo = grupos[grupos.length - 1];
        if (ultimo && ultimo.clave === item.grupoOrden) {
          ultimo.filas.push(item);
        } else {
          grupos.push({ clave: item.grupoOrden, total: Number(item.totalOrden || 0), filas: [item] });
        }
      });

      const filasHtml = grupos
          .map((g) =>
              g.filas
                  .map((item, idx) => {
                    const pu = Number(item.precioUnitario || 0);
                    const sub = Number(item.subtotal || 0);
                    const celdaTotal =
                        idx === 0
                            ? `<td rowspan="${g.filas.length}" class="col-total">${g.total > 0 ? num(g.total) : '-'}</td>`
                            : '';
                    return `
                <tr>
                  <td style="text-align:center;">${formatearFechaCorta(item.fecha)}</td>
                  <td style="text-align:center;">${item.ordenCompra || '—'}</td>
                  <td style="text-align:center;">${item.calendario || '—'}</td>
                  <td style="text-align:center;">${item.proveedor || '—'}</td>
                  <td>${item.articulo}</td>
                  <td style="text-align:center;">${item.unidad}</td>
                  <td style="text-align:right;">${num(item.cantidad)}</td>
                  <td style="text-align:right;">${pu > 0 ? num(pu) : ''}</td>
                  <td style="text-align:right;">${sub > 0 ? num(sub) : ''}</td>
                  ${celdaTotal}
                </tr>
              `;
                  })
                  .join('')
          )
          .join('');

      const ventana = window.open('', '_blank', 'width=1120,height=760');
      if (!ventana) return;

      ventana.document.write(`
        <!DOCTYPE html>
        <html>
          <head>
            <title>Compras Efectuadas - IESTP Cañete</title>
            <style>
              @page { size: landscape; margin: 10mm; }
              body { font-family: Arial, sans-serif; color: #111; margin: 0; font-size: 10.5px; }
              .top { display: flex; align-items: center; justify-content: center; gap: 14px; margin-bottom: 10px; }
              .top img { height: 46px; object-fit: contain; }
              .titulos { text-align: center; }
              .titulos .inst { font-size: 11px; font-weight: bold; color: #365314; }
              .titulos h1 { margin: 2px 0 0; font-size: 15px; font-weight: bold; letter-spacing: 0.4px; }
              table { width: 100%; border-collapse: collapse; }
              th, td { border: 1px solid #333; padding: 4px 6px; vertical-align: middle; }
              thead th { background: #d9e2b8; color: #1f2937; font-weight: bold; text-align: center; font-size: 10px; }
              .col-total { background: #eef3dc; text-align: right; font-weight: bold; vertical-align: bottom; white-space: nowrap; }
              .footer-row td { font-weight: bold; font-size: 12px; padding: 7px 6px; }
              .footer-total { background: #d9e2b8; text-align: right; font-size: 12.5px; }
              .pie { margin-top: 8px; font-size: 9px; color: #555; display: flex; justify-content: space-between; }
            </style>
          </head>
          <body>
            <div class="top">
              <img src="${logoUrl}" alt="Escudo IESTP Cañete" onerror="this.style.display='none'" />
              <div class="titulos">
                <div class="inst">INSTITUTO DE EDUCACIÓN SUPERIOR TECNOLÓGICO PÚBLICO "CAÑETE"</div>
                <h1>COMPRAS EFECTUADAS ${textoRangoTitulo(desde, hasta)}</h1>
              </div>
            </div>

            <table>
              <thead>
                <tr>
                  <th style="width:68px;">FECHA</th>
                  <th style="width:78px;">ORDEN DE COMPRA N°</th>
                  <th style="width:76px;">CALENDARIO</th>
                  <th style="width:155px;">PROVEEDOR</th>
                  <th>ARTÍCULOS</th>
                  <th style="width:62px;">UNIDAD</th>
                  <th style="width:68px;">CANTIDAD</th>
                  <th style="width:68px;">PRECIO UNITARIO</th>
                  <th style="width:76px;">SUB-TOTAL</th>
                  <th style="width:82px;">TOTAL</th>
                </tr>
              </thead>
              <tbody>
                ${filasHtml || '<tr><td colspan="10" style="text-align:center; padding:16px;">Sin registros en el período seleccionado</td></tr>'}
                <tr class="footer-row">
                  <td colspan="9" style="text-align:right;">TOTAL DE COMPRAS</td>
                  <td class="footer-total">${num(totalCompras)}</td>
                </tr>
              </tbody>
            </table>

            <div class="pie">
              <span>SIGA · Sistema de Gestión de Almacén</span>
              <span>Impreso: ${new Date().toLocaleString('es-PE')}</span>
            </div>
            <script>window.onload = function() { window.print(); };</script>
          </body>
        </html>
      `);
      ventana.document.close();
      return;
    }

    // Impresión estándar para los otros 4 modelos con cabecera institucional
    window.print();
  };

  const exportarCsvActual = () => {
    let headers = [];
    let rows = [];
    let nombreArchivo = 'reporte_siga.csv';

    if (tipoReporte === 'compras') {
      nombreArchivo = `compras_efectuadas_${desde || 'inicio'}_${hasta || 'fin'}.csv`;
      headers = [
        'Fecha',
        'Orden de Compra N',
        'Calendario',
        'Proveedor',
        'Articulos',
        'Unidad',
        'Cantidad',
        'Precio Unitario',
        'Sub-Total',
        'Total Orden',
      ];
      rows = comprasFiltradas.map((c, idx) => [
        formatearFechaCorta(c.fecha),
        (c.ordenCompra || '').replaceAll(',', ';'),
        c.calendario || '',
        (c.proveedor || '').replaceAll(',', ';'),
        (c.articulo || '').replaceAll(',', ';'),
        c.unidad || '',
        Number(c.cantidad || 0).toFixed(2),
        Number(c.precioUnitario || 0).toFixed(2),
        Number(c.subtotal || 0).toFixed(2),
        esUltimaFilaDeGrupo(comprasFiltradas, idx) ? Number(c.totalOrden || 0).toFixed(2) : '',
      ]);
      rows.push(['', '', '', '', '', '', '', '', 'TOTAL DE COMPRAS', totalCompras.toFixed(2)]);
    } else if (tipoReporte === 'valorizado' || tipoReporte === 'critico') {
      const fuente = inventarioFiltrado;
      nombreArchivo = tipoReporte === 'critico' ? 'stock_critico.csv' : 'inventario_valorizado_peps.csv';
      headers = ['Codigo', 'Descripcion', 'Cuenta Contable', 'Unidad', 'Stock', 'Stock Minimo', 'Valor PEPS (S/)'];
      rows = fuente.map((i) => [
        i.codigoInterno || i.idProducto,
        i.nombreProducto.replaceAll(',', ';'),
        i.codigoCuenta || '',
        i.unidadMedida,
        Number(i.stockGeneral).toFixed(2),
        Number(i.stockMinimo).toFixed(2),
        Number(i.valorTotalPeps).toFixed(2),
      ]);
    } else if (tipoReporte === 'cuentas') {
      nombreArchivo = 'resumen_cuentas_contables.csv';
      headers = ['Cuenta', 'Denominacion', 'Cant. Bienes', 'Unidades Totales', 'Valor Total PEPS (S/)'];
      rows = cuentas.map((c) => [
        c.codigoCuenta,
        c.nombreCuenta.replaceAll(',', ';'),
        c.cantidadProductos,
        Number(c.stockTotal).toFixed(2),
        Number(c.valorTotalPeps).toFixed(2),
      ]);
    } else {
      nombreArchivo = 'consumo_por_area.csv';
      headers = ['Area Solicitante', 'Total PECOSAs', 'Unidades Despachadas', 'Valor Consumido (S/)'];
      rows = consumoAreas.map((a) => [
        a.nombreArea.replaceAll(',', ';'),
        a.totalPecosas,
        Number(a.unidadesDespachadas).toFixed(2),
        Number(a.valorTotalConsumido).toFixed(2),
      ]);
    }

    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = nombreArchivo;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
      <div className="space-y-6 min-w-0">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h2 className="text-3xl font-bold text-[#064c32]">Centro de Reportes Oficiales</h2>
            <p className="text-base text-slate-600 mt-1">
              Reporte oficial de Compras Efectuadas, balance valorizado PEPS, cuentas contables y consumo por área.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
                type="button"
                onClick={imprimirReporteOficial}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#064c32] hover:bg-[#053b27] text-white text-base font-semibold cursor-pointer"
            >
              <Printer className="w-5 h-5" /> Imprimir Formato Oficial
            </button>
            <button
                type="button"
                onClick={exportarCsvActual}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-base font-medium cursor-pointer"
            >
              <Download className="w-5 h-5" /> Exportar Excel / CSV
            </button>
          </div>
        </div>

        {error && (
            <div className="flex items-center gap-3 p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-base">
              <AlertCircle className="w-5 h-5 shrink-0" />
              <span>{error}</span>
            </div>
        )}

        {/* Tarjetas selectoras de los 5 modelos de reporte */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-3.5">
          <button
              type="button"
              onClick={() => cambiarTipoReporte('compras')}
              className={`p-4 rounded-2xl border-2 text-left transition-all cursor-pointer ${
                  tipoReporte === 'compras'
                      ? 'border-[#064c32] bg-emerald-50/70 shadow-sm'
                      : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
          >
            <div className="flex items-center justify-between mb-2">
              <ShoppingBag className="w-6 h-6 text-[#064c32]" />
              <span className="text-[11px] font-bold uppercase px-2 py-0.5 rounded bg-lime-200 text-[#064c32]">
              Principal
            </span>
            </div>
            <h3 className="text-base font-bold text-slate-900">Compras Efectuadas</h3>
            <p className="text-sm text-[#064c32] font-semibold mt-0.5">S/ {num(totalCompras)}</p>
          </button>

          <button
              type="button"
              onClick={() => cambiarTipoReporte('valorizado')}
              className={`p-4 rounded-2xl border-2 text-left transition-all cursor-pointer ${
                  tipoReporte === 'valorizado'
                      ? 'border-[#064c32] bg-emerald-50/70 shadow-sm'
                      : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
          >
            <BarChart3 className="w-6 h-6 text-[#064c32] mb-2" />
            <h3 className="text-base font-bold text-slate-900">Inventario Valorizado</h3>
            <p className="text-sm text-slate-600 mt-0.5">S/ {num(totalValorizado)}</p>
          </button>

          <button
              type="button"
              onClick={() => cambiarTipoReporte('cuentas')}
              className={`p-4 rounded-2xl border-2 text-left transition-all cursor-pointer ${
                  tipoReporte === 'cuentas'
                      ? 'border-[#064c32] bg-emerald-50/70 shadow-sm'
                      : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
          >
            <BookOpen className="w-6 h-6 text-[#064c32] mb-2" />
            <h3 className="text-base font-bold text-slate-900">Resumen por Cuenta</h3>
            <p className="text-sm text-slate-600 mt-0.5">{cuentas.length} cuenta(s)</p>
          </button>

          <button
              type="button"
              onClick={() => cambiarTipoReporte('areas')}
              className={`p-4 rounded-2xl border-2 text-left transition-all cursor-pointer ${
                  tipoReporte === 'areas'
                      ? 'border-[#064c32] bg-emerald-50/70 shadow-sm'
                      : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
          >
            <Building2 className="w-6 h-6 text-[#064c32] mb-2" />
            <h3 className="text-base font-bold text-slate-900">Consumo por Área</h3>
            <p className="text-sm text-slate-600 mt-0.5">{consumoAreas.length} área(s)</p>
          </button>

          <button
              type="button"
              onClick={() => cambiarTipoReporte('critico')}
              className={`p-4 rounded-2xl border-2 text-left transition-all cursor-pointer ${
                  tipoReporte === 'critico'
                      ? 'border-red-600 bg-red-50/70 shadow-sm'
                      : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
          >
            <AlertTriangle className="w-6 h-6 text-red-600 mb-2" />
            <h3 className="text-base font-bold text-slate-900">Stock Crítico</h3>
            <p className="text-sm text-red-700 font-semibold mt-0.5">{stockCritico.length} en alerta</p>
          </button>
        </div>

        {/* Barra de filtros */}
        <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
          {(tipoReporte === 'compras' || tipoReporte === 'areas') && (
              <>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">Desde</label>
                  <input
                      type="date"
                      value={desde}
                      onChange={(e) => {
                        setDesde(e.target.value);
                        pag.reiniciarPagina();
                      }}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">Hasta</label>
                  <input
                      type="date"
                      value={hasta}
                      onChange={(e) => {
                        setHasta(e.target.value);
                        pag.reiniciarPagina();
                      }}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
                  />
                </div>
              </>
          )}

          {tipoReporte === 'compras' && (
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">Proveedor</label>
                <select
                    value={idProveedor}
                    onChange={(e) => {
                      setIdProveedor(e.target.value);
                      pag.reiniciarPagina();
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
                >
                  <option value="">Todos los proveedores</option>
                  {proveedores.map((p) => (
                      <option key={p.idProveedor} value={p.idProveedor}>
                        {p.razonSocial}
                      </option>
                  ))}
                </select>
              </div>
          )}

          {(tipoReporte === 'compras' || tipoReporte === 'valorizado' || tipoReporte === 'critico') && (
              <div className={tipoReporte === 'compras' ? '' : 'md:col-span-2 lg:col-span-4'}>
                <label className="block text-xs font-semibold text-slate-500 mb-1">Búsqueda rápida</label>
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <input
                      type="text"
                      placeholder={
                        tipoReporte === 'compras'
                            ? 'Buscar artículo, proveedor, O/C o mes...'
                            : 'Buscar bien, código interno o cuenta contable...'
                      }
                      value={busqueda}
                      onChange={(e) => {
                        setBusqueda(e.target.value);
                        pag.reiniciarPagina();
                      }}
                      className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>
          )}
        </div>

        {/* Tabla principal */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col">
          {tipoReporte === 'compras' && (
              <div className="px-6 py-4 border-b border-slate-200 bg-[#eef3dc]/70 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-lg font-bold text-[#064c32]">
                    COMPRAS EFECTUADAS {textoRangoTitulo(desde, hasta)}
                  </h3>
                  <p className="text-xs text-slate-600">
                    {comprasFiltradas.length} registro(s) encontrado(s) · Formato oficial IESTP Cañete
                  </p>
                </div>
                <div className="text-right">
                  <span className="text-xs font-semibold text-slate-600 block">TOTAL DE COMPRAS</span>
                  <span className="text-xl font-bold text-[#064c32]">S/ {num(totalCompras)}</span>
                </div>
              </div>
          )}

          <div className="overflow-x-auto">
            {cargando ? (
                <div className="p-8 text-center text-lg text-slate-500">Generando reporte...</div>
            ) : tipoReporte === 'compras' ? (
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                  <tr className="bg-[#064c32] text-white text-xs uppercase">
                    <th className="py-3 px-3">Fecha</th>
                    <th className="py-3 px-3">Orden de Compra N°</th>
                    <th className="py-3 px-3">Calendario</th>
                    <th className="py-3 px-3">Proveedor</th>
                    <th className="py-3 px-3">Artículos</th>
                    <th className="py-3 px-3">Unidad</th>
                    <th className="py-3 px-3 text-right">Cantidad</th>
                    <th className="py-3 px-3 text-right">P. Unitario</th>
                    <th className="py-3 px-3 text-right">Sub-Total</th>
                    <th className="py-3 px-3 text-right bg-emerald-900">Total Orden</th>
                  </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                  {pag.itemsPaginados.length === 0 ? (
                      <tr>
                        <td colSpan={10} className="py-10 text-center text-slate-500 text-base">
                          No hay compras registradas en este rango. Ajusta las fechas o registra una Nota de Entrada (NEA).
                        </td>
                      </tr>
                  ) : (
                      pag.itemsPaginados.map((c, idx) => {
                        const mostrarTotal = esUltimaFilaDeGrupo(pag.itemsPaginados, idx);
                        return (
                            <tr key={c.idLote} className="hover:bg-slate-50">
                              <td className="py-3 px-3 whitespace-nowrap">{formatearFechaCorta(c.fecha)}</td>
                              <td className="py-3 px-3 font-mono font-semibold text-[#064c32] whitespace-nowrap">
                                {c.ordenCompra}
                              </td>
                              <td className="py-3 px-3 whitespace-nowrap text-slate-600">{c.calendario}</td>
                              <td className="py-3 px-3 font-medium text-slate-800">{c.proveedor}</td>
                              <td className="py-3 px-3 font-semibold text-slate-900">{c.articulo}</td>
                              <td className="py-3 px-3 text-center whitespace-nowrap">{c.unidad}</td>
                              <td className="py-3 px-3 text-right whitespace-nowrap">{num(c.cantidad)}</td>
                              <td className="py-3 px-3 text-right whitespace-nowrap">
                                {Number(c.precioUnitario) > 0 ? num(c.precioUnitario) : '—'}
                              </td>
                              <td className="py-3 px-3 text-right whitespace-nowrap">
                                {Number(c.subtotal) > 0 ? num(c.subtotal) : '—'}
                              </td>
                              <td className="py-3 px-3 text-right font-bold text-[#064c32] bg-emerald-50/60 whitespace-nowrap">
                                {mostrarTotal ? (Number(c.totalOrden) > 0 ? num(c.totalOrden) : '—') : ''}
                              </td>
                            </tr>
                        );
                      })
                  )}
                  </tbody>
                </table>
            ) : tipoReporte === 'valorizado' || tipoReporte === 'critico' ? (
                <table className="w-full text-left border-collapse text-base">
                  <thead>
                  <tr className="bg-[#064c32] text-white text-sm uppercase">
                    <th className="py-3.5 px-4">Código</th>
                    <th className="py-3.5 px-4">Descripción del Bien</th>
                    <th className="py-3.5 px-4">Cuenta Contable</th>
                    <th className="py-3.5 px-4">Unidad</th>
                    <th className="py-3.5 px-4 text-right">Stock Actual</th>
                    <th className="py-3.5 px-4 text-right">Stock Mín.</th>
                    <th className="py-3.5 px-4 text-right">Valorizado PEPS (S/)</th>
                  </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                  {pag.itemsPaginados.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-8 text-center text-slate-500">
                          No existen registros para este reporte.
                        </td>
                      </tr>
                  ) : (
                      pag.itemsPaginados.map((i) => (
                          <tr key={i.idProducto} className="hover:bg-slate-50">
                            <td className="py-3.5 px-4 font-mono text-sm font-bold text-[#064c32]">{i.codigoInterno}</td>
                            <td className="py-3.5 px-4 font-semibold">{i.nombreProducto}</td>
                            <td className="py-3.5 px-4 font-mono text-sm">{i.codigoCuenta || '—'}</td>
                            <td className="py-3.5 px-4">{i.unidadMedida}</td>
                            <td className="py-3.5 px-4 text-right font-bold">{num(i.stockGeneral)}</td>
                            <td className="py-3.5 px-4 text-right text-slate-600">{num(i.stockMinimo)}</td>
                            <td className="py-3.5 px-4 text-right font-bold text-[#064c32]">
                              S/ {num(i.valorTotalPeps)}
                            </td>
                          </tr>
                      ))
                  )}
                  </tbody>
                </table>
            ) : tipoReporte === 'cuentas' ? (
                <table className="w-full text-left border-collapse text-base">
                  <thead>
                  <tr className="bg-[#064c32] text-white text-sm uppercase">
                    <th className="py-3.5 px-4">Cuenta Contable</th>
                    <th className="py-3.5 px-4">Denominación</th>
                    <th className="py-3.5 px-4 text-right">Nº de Bienes</th>
                    <th className="py-3.5 px-4 text-right">Unidades en Stock</th>
                    <th className="py-3.5 px-4 text-right">Valorizado PEPS (S/)</th>
                  </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                  {pag.itemsPaginados.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-slate-500">
                          No existen cuentas con bienes registrados.
                        </td>
                      </tr>
                  ) : (
                      pag.itemsPaginados.map((c) => (
                          <tr key={c.codigoCuenta} className="hover:bg-slate-50">
                            <td className="py-3.5 px-4 font-mono font-bold text-[#064c32]">{c.codigoCuenta}</td>
                            <td className="py-3.5 px-4 font-semibold">{c.nombreCuenta}</td>
                            <td className="py-3.5 px-4 text-right">{c.cantidadProductos}</td>
                            <td className="py-3.5 px-4 text-right">{num(c.stockTotal)}</td>
                            <td className="py-3.5 px-4 text-right font-bold text-[#064c32]">
                              S/ {num(c.valorTotalPeps)}
                            </td>
                          </tr>
                      ))
                  )}
                  </tbody>
                </table>
            ) : (
                <table className="w-full text-left border-collapse text-base">
                  <thead>
                  <tr className="bg-[#064c32] text-white text-sm uppercase">
                    <th className="py-3.5 px-4">Área Solicitante</th>
                    <th className="py-3.5 px-4 text-right">PECOSAs Despachadas</th>
                    <th className="py-3.5 px-4 text-right">Unidades Entregadas</th>
                    <th className="py-3.5 px-4 text-right">Total Consumido (S/)</th>
                  </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                  {pag.itemsPaginados.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-8 text-center text-slate-500">
                          Aún no hay consumos despachados en el rango seleccionado.
                        </td>
                      </tr>
                  ) : (
                      pag.itemsPaginados.map((a) => (
                          <tr key={a.idArea} className="hover:bg-slate-50">
                            <td className="py-3.5 px-4 font-semibold">{a.nombreArea}</td>
                            <td className="py-3.5 px-4 text-right">{a.totalPecosas}</td>
                            <td className="py-3.5 px-4 text-right">{num(a.unidadesDespachadas)}</td>
                            <td className="py-3.5 px-4 text-right font-bold text-[#064c32]">
                              S/ {num(a.valorTotalConsumido)}
                            </td>
                          </tr>
                      ))
                  )}
                  </tbody>
                </table>
            )}
          </div>

          {!cargando && (
              <Paginacion
                  paginaActual={pag.paginaActual}
                  totalPaginas={pag.totalPaginas}
                  totalRegistros={pag.totalRegistros}
                  porPagina={pag.porPagina}
                  desde={pag.desde}
                  hasta={pag.hasta}
                  onCambiarPagina={pag.irAPagina}
                  onCambiarPorPagina={pag.cambiarPorPagina}
              />
          )}
        </div>
      </div>
  );
}
