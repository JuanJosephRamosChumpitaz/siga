import { useEffect, useMemo, useRef, useState } from 'react';
import {
  FileInput,
  Layers,
  Plus,
  Trash2,
  Printer,
  ScanBarcode,
  AlertCircle,
  CheckCircle2,
  Eye,
  X,
  CalendarClock,
  Search,
  ShoppingCart,
  Gift,
} from 'lucide-react';
import { entradaService } from '../services/entradaService';
import { catalogoService } from '../services/catalogoService';
import { usePaginacion } from '../hooks/usepaginacion';
import Paginacion from '../components/ui/paginacion';

function obtenerFechaHoraLocal() {
  const ahora = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return {
    fecha: `${ahora.getFullYear()}-${pad(ahora.getMonth() + 1)}-${pad(ahora.getDate())}`,
    hora: `${pad(ahora.getHours())}:${pad(ahora.getMinutes())}`,
  };
}

function crearCabeceraInicial(tipoIngreso = 'OC') {
  const { fecha, hora } = obtenerFechaHoraLocal();
  return {
    tipoIngreso, // 'OC' | 'NEA'
    numeroDocumento: '',
    fechaEmision: fecha,
    horaEmision: hora,
    idProveedor: '',
    procedencia: '',
    destino: 'IESTP "CAÑETE"',
    referencia: '',
    modalidad: tipoIngreso === 'OC' ? 'COMPRA DIRECTA' : 'DONACIÓN',
    observaciones: '',
  };
}

function formatearFecha(iso) {
  if (!iso) return '—';
  const fecha = new Date(iso);
  if (Number.isNaN(fecha.getTime())) return iso;
  return fecha.toLocaleDateString('es-PE', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

function formatearFechaHora(iso) {
  if (!iso) return '—';
  const fecha = new Date(iso);
  if (Number.isNaN(fecha.getTime())) return iso;
  return fecha.toLocaleString('es-PE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function obtenerEstadoVencimiento(lote) {
  if (!lote.perecible || !lote.fechaVencimiento) {
    return { texto: 'No perecible', clase: 'bg-slate-100 text-slate-600' };
  }
  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);
  const vence = new Date(`${lote.fechaVencimiento}T00:00:00`);
  const diffDias = Math.ceil((vence - hoy) / (1000 * 60 * 60 * 24));

  if (diffDias < 0) {
    return { texto: `Vencido (${Math.abs(diffDias)}d)`, clase: 'bg-red-100 text-red-800' };
  }
  if (diffDias <= 30) {
    return { texto: `Vence en ${diffDias}d`, clase: 'bg-amber-100 text-amber-800' };
  }
  return { texto: 'Vigente', clase: 'bg-emerald-100 text-emerald-800' };
}

export default function MovimientosView() {
  const [tab, setTab] = useState('entradas');
  const [notas, setNotas] = useState([]);
  const [lotes, setLotes] = useState([]);
  const [productos, setProductos] = useState([]);
  const [proveedores, setProveedores] = useState([]);

  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  const [mensaje, setMensaje] = useState('');

  // Formulario Ingreso (Orden de Compra o NEA)
  const [cabecera, setCabecera] = useState(() => crearCabeceraInicial('OC'));
  const [items, setItems] = useState([]);
  const [codigoEscaner, setCodigoEscaner] = useState('');

  // Autocompletado libre de proveedor / procedencia
  const [mostrarSugerenciasProv, setMostrarSugerenciasProv] = useState(false);
  const proveedorRef = useRef(null);

  // Buscador predictivo de bienes
  const [busquedaProducto, setBusquedaProducto] = useState('');
  const [mostrarSugerencias, setMostrarSugerencias] = useState(false);
  const buscadorRef = useRef(null);

  // Filtros de Historial y Lotes
  const [filtroNea, setFiltroNea] = useState('');
  const [filtroLote, setFiltroLote] = useState('');
  const [soloConStock, setSoloConStock] = useState(true);
  const [soloPorVencer, setSoloPorVencer] = useState(false);

  // Modal de visualización / impresión
  const [neaActiva, setNeaActiva] = useState(null);

  const cargarTodo = async () => {
    setCargando(true);
    setError('');
    try {
      const [notasData, lotesData, prodData, provData] = await Promise.all([
        entradaService.listarNotasEntrada(),
        entradaService.listarLotes(false),
        catalogoService.listarProductos(true),
        catalogoService.listarProveedores(true),
      ]);
      setNotas(notasData);
      setLotes(lotesData);
      setProductos(prodData);
      setProveedores(provData);
    } catch (err) {
      setError(err.response?.data?.message || 'No se pudo cargar el módulo de entradas y lotes.');
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    cargarTodo();
  }, []);

  useEffect(() => {
    const manejarClickFuera = (event) => {
      if (buscadorRef.current && !buscadorRef.current.contains(event.target)) {
        setMostrarSugerencias(false);
      }
      if (proveedorRef.current && !proveedorRef.current.contains(event.target)) {
        setMostrarSugerenciasProv(false);
      }
    };
    document.addEventListener('mousedown', manejarClickFuera);
    return () => document.removeEventListener('mousedown', manejarClickFuera);
  }, []);

  const notificar = (texto) => {
    setMensaje(texto);
    setError('');
    setTimeout(() => setMensaje(''), 4500);
  };

  const cambiarTipoIngreso = (nuevoTipo) => {
    setCabecera((prev) => ({
      ...prev,
      tipoIngreso: nuevoTipo,
      modalidad: nuevoTipo === 'OC' ? 'COMPRA DIRECTA' : 'DONACIÓN',
    }));
  };

  const sugerenciasProveedores = useMemo(() => {
    const q = (cabecera.procedencia || '').trim().toLowerCase();
    const lista = q
        ? proveedores.filter(
            (p) =>
                (p.razonSocial || '').toLowerCase().includes(q) ||
                (p.ruc || '').toLowerCase().includes(q)
        )
        : proveedores;
    return lista.slice(0, 8);
  }, [proveedores, cabecera.procedencia]);

  const sugerenciasProductos = useMemo(() => {
    const q = busquedaProducto.trim().toLowerCase();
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
  }, [productos, busquedaProducto]);

  const agregarProductoALista = (prod) => {
    if (!prod) return;
    setItems((prev) => {
      const existe = prev.find((i) => i.idProducto === prod.idProducto);
      if (existe) {
        return prev.map((i) =>
            i.idProducto === prod.idProducto
                ? { ...i, cantidad: String((Number(i.cantidad || 0) + 1).toFixed(2)) }
                : i
        );
      }
      return [
        ...prev,
        {
          idProducto: prod.idProducto,
          codigoInterno: prod.codigoInterno,
          nombre: prod.nombre,
          unidad: prod.abreviaturaUnidad || prod.nombreUnidad,
          perecible: Boolean(prod.perecible),
          cantidad: '1.00',
          costoUnitario: String(prod.precioUnidad ?? '0.00'),
          fechaVencimiento: '',
        },
      ];
    });
  };

  const seleccionarDesdeBuscador = (prod) => {
    agregarProductoALista(prod);
    setBusquedaProducto('');
    setMostrarSugerencias(false);
  };

  const handleEscaner = async (e) => {
    e.preventDefault();
    if (!codigoEscaner.trim()) return;
    setError('');
    try {
      const prod = await catalogoService.buscarProductoPorCodigo(codigoEscaner.trim());
      agregarProductoALista(prod);
      setCodigoEscaner('');
    } catch (err) {
      setError(err.response?.data?.message || 'Código no encontrado en el catálogo.');
    }
  };

  const actualizarItem = (idProducto, campo, valor) => {
    setItems((prev) =>
        prev.map((i) => (i.idProducto === idProducto ? { ...i, [campo]: valor } : i))
    );
  };

  const quitarItem = (idProducto) => {
    setItems((prev) => prev.filter((i) => i.idProducto !== idProducto));
  };

  const handleEscribirProveedor = (texto) => {
    const exacto = proveedores.find(
        (p) => (p.razonSocial || '').toLowerCase() === texto.trim().toLowerCase()
    );
    setCabecera((prev) => ({
      ...prev,
      procedencia: texto,
      idProveedor: exacto ? String(exacto.idProveedor) : '',
    }));
    setMostrarSugerenciasProv(true);
  };

  const seleccionarProveedor = (prov) => {
    setCabecera((prev) => ({
      ...prev,
      idProveedor: String(prov.idProveedor),
      procedencia: prov.razonSocial,
    }));
    setMostrarSugerenciasProv(false);
  };

  const registrarIngreso = async (e) => {
    e.preventDefault();
    setError('');

    if (items.length === 0) {
      setError('Agrega al menos un bien antes de registrar el ingreso.');
      return;
    }

    for (const item of items) {
      if (Number(item.cantidad) <= 0) {
        setError(`La cantidad de "${item.nombre}" debe ser mayor a cero.`);
        return;
      }
      if (item.perecible && !item.fechaVencimiento) {
        setError(`El bien "${item.nombre}" es perecible y requiere fecha de vencimiento.`);
        return;
      }
    }

    setGuardando(true);
    try {
      const esOc = cabecera.tipoIngreso === 'OC';
      const anio = cabecera.fechaEmision ? cabecera.fechaEmision.slice(0, 4) : new Date().getFullYear();
      const numRaw = cabecera.numeroDocumento.trim().toUpperCase();

      let numeroNeaFinal = null;
      let referenciaFinal = cabecera.referencia.trim() || null;

      if (esOc) {
        if (numRaw) {
          numeroNeaFinal = numRaw.startsWith('OC-') ? numRaw : `OC-${numRaw}-${anio}`;
          referenciaFinal = referenciaFinal ? `${numRaw} · ${referenciaFinal}` : numRaw;
        }
      } else if (numRaw) {
        numeroNeaFinal = numRaw.startsWith('NEA-') ? numRaw : `NEA-${numRaw}-${anio}`;
      }

      const horaFinal = cabecera.horaEmision || obtenerFechaHoraLocal().hora;
      const payload = {
        numeroNea: numeroNeaFinal,
        fechaEmision: cabecera.fechaEmision ? `${cabecera.fechaEmision}T${horaFinal}:00` : null,
        idProveedor: cabecera.idProveedor ? Number(cabecera.idProveedor) : null,
        procedencia: cabecera.procedencia.trim(),
        destino: cabecera.destino.trim() || 'IESTP "CAÑETE"',
        referencia: referenciaFinal,
        modalidad: cabecera.modalidad.trim() || (esOc ? 'COMPRA DIRECTA' : 'DONACIÓN'),
        observaciones: cabecera.observaciones.trim() || null,
        items: items.map((i) => ({
          idProducto: i.idProducto,
          cantidad: Number(i.cantidad),
          costoUnitario: Number(i.costoUnitario || 0),
          fechaVencimiento: i.fechaVencimiento || null,
        })),
      };

      const creada = await entradaService.registrarNotaEntrada(payload);
      notificar(`Ingreso ${creada.numeroNea} registrado correctamente. Stock y Kardex actualizados.`);
      setCabecera(crearCabeceraInicial(cabecera.tipoIngreso));
      setItems([]);
      setNeaActiva(creada);
      await cargarTodo();
    } catch (err) {
      setError(err.response?.data?.message || 'No se pudo registrar el ingreso a almacén.');
    } finally {
      setGuardando(false);
    }
  };

  const imprimirDocumentoOficial = (nota) => {
    if (!nota) return;
    const esOrdenCompra = (nota.numeroNea || '').toUpperCase().startsWith('OC-');
    const escudoIestp = `${window.location.origin}/img/escudo-iestp.png`;
    const fecha = new Date(nota.fechaEmision);
    const dia = String(fecha.getDate()).padStart(2, '0');
    const mes = String(fecha.getMonth() + 1).padStart(2, '0');
    const anio = fecha.getFullYear();

    const filas = nota.items
        .map(
            (it) => `
        <tr>
          <td style="text-align:center;">${it.codigoInterno || it.idProducto}</td>
          <td style="text-align:right;">${Number(it.cantidadInicial).toFixed(2)}</td>
          <td>
            <strong>${it.nombreProducto}</strong><br/>
            <span style="font-size:11px; color:#444;">Cuenta: ${it.codigoCuenta || '—'}${
                it.fechaVencimiento ? ` · Vence: ${it.fechaVencimiento}` : ''
            }</span>
          </td>
          <td style="text-align:center;">${it.unidadMedida || 'UND'}</td>
          <td style="text-align:right;">S/ ${Number(it.costoUnitario).toFixed(2)}</td>
          <td style="text-align:right;">S/ ${Number(it.subtotal).toFixed(2)}</td>
        </tr>
      `
        )
        .join('');

    const ventana = window.open('', '_blank', 'width=900,height=700');
    if (!ventana) return;

    ventana.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>${esOrdenCompra ? 'Ingreso O/C' : 'Nota de Entrada'} - ${nota.numeroNea}</title>
          <style>
            body { font-family: Arial, sans-serif; padding: 28px; color: #111; }
            .header { display: flex; align-items: center; justify-content: center; gap: 14px; margin-bottom: 18px; }
            .header img { height: 50px; object-fit: contain; }
            .header-text { text-align: center; }
            .header h2 { margin: 0; font-size: 15px; }
            .header h3 { margin: 5px 0 2px; font-size: 15px; text-decoration: underline; color: #064c32; }
            .meta { width: 100%; border-collapse: collapse; margin-bottom: 16px; font-size: 13px; }
            .meta td { border: 1px solid #333; padding: 6px 8px; }
            .meta .lbl { font-weight: bold; background: #f2f2f2; width: 160px; }
            .tabla { width: 100%; border-collapse: collapse; font-size: 13px; }
            .tabla th, .tabla td { border: 1px solid #333; padding: 7px 8px; }
            .tabla th { background: #e8f5ee; }
            .total { text-align: right; font-weight: bold; font-size: 14px; margin-top: 12px; }
            .firmas { display: flex; justify-content: space-around; margin-top: 64px; text-align: center; font-size: 12px; }
            .firma-linea { border-top: 1px solid #111; width: 220px; padding-top: 6px; }
          </style>
        </head>
        <body>
          <div class="header">
            <img src="${escudoIestp}" alt="Escudo IESTP" onerror="this.style.display='none'" />
            <div class="header-text">
              <h2>INSTITUTO DE EDUCACIÓN SUPERIOR TECNOLÓGICO PÚBLICO "CAÑETE"</h2>
              <h3>${esOrdenCompra ? 'COMPROBANTE DE INGRESO POR ORDEN DE COMPRA' : 'NOTA DE ENTRADA A ALMACÉN (NEA)'}</h3>
              <div style="font-size:15px; font-weight:bold; margin-top:4px;">Nº ${nota.numeroNea}</div>
            </div>
          </div>

          <table class="meta">
            <tr>
              <td class="lbl">${esOrdenCompra ? 'PROVEEDOR' : 'PROCEDENCIA'}</td>
              <td>${nota.proveedorRuc ? `${nota.proveedorRuc} - ${nota.proveedorRazonSocial}` : nota.procedencia}</td>
              <td class="lbl" style="width:90px;">FECHA</td>
              <td style="width:120px; text-align:center;">${dia} / ${mes} / ${anio}</td>
            </tr>
            <tr>
              <td class="lbl">DESTINO</td>
              <td colspan="3">${nota.destino}</td>
            </tr>
            <tr>
              <td class="lbl">${esOrdenCompra ? 'O/C · FACTURA / GUÍA' : 'REFERENCIA'}</td>
              <td>${nota.referencia || '—'}</td>
              <td class="lbl">MODALIDAD</td>
              <td>${nota.modalidad || '—'}</td>
            </tr>
          </table>

          <table class="tabla">
            <thead>
              <tr>
                <th style="width:90px;">CÓDIGO</th>
                <th style="width:80px;">CANT.</th>
                <th>DESCRIPCIÓN</th>
                <th style="width:100px;">UND. MEDIDA</th>
                <th style="width:100px;">P. UNIT</th>
                <th style="width:110px;">P. TOTAL</th>
              </tr>
            </thead>
            <tbody>${filas}</tbody>
          </table>

          <div class="total">TOTAL VALORIZADO: S/ ${Number(nota.totalValorizado).toFixed(2)}</div>

          <div class="firmas">
            <div class="firma-linea">
              <strong>RESPONSABLE DE ALMACÉN</strong><br/>
              ${nota.responsableNombre || ''}
            </div>
            <div class="firma-linea">
              <strong>V° B° ADMINISTRACIÓN</strong>
            </div>
          </div>

          <script>window.onload = function() { window.print(); };</script>
        </body>
      </html>
    `);
    ventana.document.close();
  };

  const totalFormulario = items.reduce(
      (acc, it) => acc + Number(it.cantidad || 0) * Number(it.costoUnitario || 0),
      0
  );

  const notasFiltradas = useMemo(() => {
    const q = filtroNea.trim().toLowerCase();
    if (!q) return notas;
    return notas.filter(
        (n) =>
            (n.numeroNea || '').toLowerCase().includes(q) ||
            (n.procedencia || '').toLowerCase().includes(q) ||
            (n.referencia || '').toLowerCase().includes(q) ||
            (n.modalidad || '').toLowerCase().includes(q)
    );
  }, [notas, filtroNea]);

  const lotesFiltrados = useMemo(() => {
    const q = filtroLote.trim().toLowerCase();
    return lotes.filter((l) => {
      if (soloConStock && Number(l.cantidadRestante) <= 0) return false;
      if (soloPorVencer) {
        if (!l.perecible || !l.fechaVencimiento) return false;
        const hoy = new Date();
        hoy.setHours(0, 0, 0, 0);
        const vence = new Date(`${l.fechaVencimiento}T00:00:00`);
        const diffDias = Math.ceil((vence - hoy) / (1000 * 60 * 60 * 24));
        if (diffDias > 30) return false;
      }
      if (!q) return true;
      return (
          (l.nombreProducto || '').toLowerCase().includes(q) ||
          (l.codigoInterno || '').toLowerCase().includes(q) ||
          (l.numeroNea || '').toLowerCase().includes(q) ||
          (l.documentoSustento || '').toLowerCase().includes(q) ||
          (l.proveedor || '').toLowerCase().includes(q) ||
          String(l.idLote).includes(q)
      );
    });
  }, [lotes, soloConStock, soloPorVencer, filtroLote]);

  const pagNotas = usePaginacion(notasFiltradas, 10);
  const pagLotes = usePaginacion(lotesFiltrados, 10);
  const esOrdenCompra = cabecera.tipoIngreso === 'OC';

  return (
      <div className="space-y-6 min-w-0">
        <div>
          <h2 className="text-3xl font-bold text-[#064c32]">Ingresos a Almacén (O/C y NEA) y Lotes</h2>
          <p className="text-base text-slate-600 mt-1">
            Registra ingresos por Orden de Compra o por Nota de Entrada (donaciones/otros); crea lotes PEPS, suma stock y actualiza el Kardex.
          </p>
        </div>

        {error && (
            <div className="flex items-center gap-3 p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-base">
              <AlertCircle className="w-5 h-5 shrink-0" />
              <span>{error}</span>
            </div>
        )}

        {mensaje && (
            <div className="flex items-center gap-3 p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-base">
              <CheckCircle2 className="w-5 h-5 shrink-0" />
              <span>{mensaje}</span>
            </div>
        )}

        {/* Pestañas */}
        <div className="flex flex-wrap gap-3 border-b border-slate-200 pb-3">
          <button
              type="button"
              onClick={() => setTab('entradas')}
              className={`flex items-center gap-2 px-5 py-3 rounded-xl text-base font-semibold cursor-pointer ${
                  tab === 'entradas'
                      ? 'bg-[#064c32] text-white'
                      : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-100'
              }`}
          >
            <FileInput className="w-5 h-5" />
            Órdenes de Compra y NEAs ({notas.length})
          </button>

          <button
              type="button"
              onClick={() => setTab('lotes')}
              className={`flex items-center gap-2 px-5 py-3 rounded-xl text-base font-semibold cursor-pointer ${
                  tab === 'lotes'
                      ? 'bg-[#064c32] text-white'
                      : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-100'
              }`}
          >
            <Layers className="w-5 h-5" />
            Lotes y Vencimientos ({lotes.length})
          </button>
        </div>

        {cargando ? (
            <div className="bg-white rounded-2xl p-8 border border-slate-200 text-center text-lg text-slate-600">
              Cargando información de almacén...
            </div>
        ) : (
            <>
              {/* TAB 1: INGRESOS (ORDEN DE COMPRA / NEA) */}
              {tab === 'entradas' && (
                  <div className="space-y-8 min-w-0">
                    <form
                        onSubmit={registrarIngreso}
                        className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-6 min-w-0"
                    >
                      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 border-b border-slate-200 pb-4">
                        <div className="space-y-2">
                          <h3 className="text-xl font-bold text-slate-900">
                            {esOrdenCompra
                                ? 'Registrar Ingreso por Orden de Compra (O/C)'
                                : 'Registrar Nota de Entrada a Almacén (NEA — Donación / Otros)'}
                          </h3>

                          {/* Selector de tipo de documento */}
                          <div className="flex flex-wrap gap-2">
                            <button
                                type="button"
                                onClick={() => cambiarTipoIngreso('OC')}
                                className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold cursor-pointer ${
                                    esOrdenCompra
                                        ? 'bg-[#064c32] text-white'
                                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                                }`}
                            >
                              <ShoppingCart className="w-4 h-4" /> Orden de Compra (Compras)
                            </button>
                            <button
                                type="button"
                                onClick={() => cambiarTipoIngreso('NEA')}
                                className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold cursor-pointer ${
                                    !esOrdenCompra
                                        ? 'bg-[#064c32] text-white'
                                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                                }`}
                            >
                              <Gift className="w-4 h-4" /> NEA (Donación / Transferencia)
                            </button>
                          </div>
                        </div>

                        <div className="text-right">
                          <span className="text-sm text-slate-500 block">Total del Ingreso</span>
                          <span className="text-2xl font-bold text-[#064c32]">S/ {totalFormulario.toFixed(2)}</span>
                        </div>
                      </div>

                      {/* Datos de cabecera */}
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                        <div className="min-w-0">
                          <label className="block text-base font-medium text-slate-700 mb-1">
                            {esOrdenCompra ? 'Nº Orden de Compra' : 'Nº NEA (Opcional)'}
                          </label>
                          <input
                              type="text"
                              placeholder={esOrdenCompra ? 'Ej. 029, 031 (o vacío auto)' : 'Auto (NEA-001-2026)'}
                              value={cabecera.numeroDocumento}
                              onChange={(e) => setCabecera({ ...cabecera, numeroDocumento: e.target.value })}
                              className="w-full px-4 py-3 rounded-xl border border-slate-300 text-base font-mono focus:outline-none focus:ring-2 focus:ring-[#064c32]"
                          />
                        </div>

                        <div className="min-w-0 grid grid-cols-5 gap-2">
                          <div className="col-span-3 min-w-0">
                            <label className="block text-base font-medium text-slate-700 mb-1">Fecha *</label>
                            <input
                                type="date"
                                required
                                value={cabecera.fechaEmision}
                                onChange={(e) => setCabecera({ ...cabecera, fechaEmision: e.target.value })}
                                className="w-full px-3 py-3 rounded-xl border border-slate-300 text-base focus:outline-none focus:ring-2 focus:ring-[#064c32]"
                            />
                          </div>
                          <div className="col-span-2 min-w-0">
                            <label className="block text-base font-medium text-slate-700 mb-1">Hora *</label>
                            <input
                                type="time"
                                required
                                value={cabecera.horaEmision}
                                onChange={(e) => setCabecera({ ...cabecera, horaEmision: e.target.value })}
                                className="w-full px-2.5 py-3 rounded-xl border border-slate-300 text-base focus:outline-none focus:ring-2 focus:ring-[#064c32]"
                            />
                          </div>
                        </div>

                        {/* Proveedor / Procedencia escribible libre o elegible del catálogo */}
                        <div ref={proveedorRef} className="relative min-w-0 lg:col-span-2">
                          <div className="flex items-center justify-between mb-1">
                            <label className="block text-base font-medium text-slate-700">
                              {esOrdenCompra ? 'Proveedor (escribe libre o elige) *' : 'Procedencia / Donante *'}
                            </label>
                            {cabecera.idProveedor && (
                                <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded">
                          Vinculado al catálogo
                        </span>
                            )}
                          </div>
                          <input
                              type="text"
                              required
                              placeholder={
                                esOrdenCompra
                                    ? 'Escribe la razón social libremente o selecciona un proveedor registrado...'
                                    : 'Ej. Municipalidad de Cañete, Donación Exalumnos, DRELP...'
                              }
                              value={cabecera.procedencia}
                              onFocus={() => setMostrarSugerenciasProv(true)}
                              onChange={(e) => handleEscribirProveedor(e.target.value)}
                              className="w-full px-4 py-3 rounded-xl border border-slate-300 text-base focus:outline-none focus:ring-2 focus:ring-[#064c32]"
                          />

                          {mostrarSugerenciasProv && sugerenciasProveedores.length > 0 && (
                              <div className="absolute z-30 left-0 right-0 mt-1 bg-white rounded-xl border border-slate-200 shadow-lg max-h-56 overflow-y-auto divide-y divide-slate-100">
                                {sugerenciasProveedores.map((p) => (
                                    <button
                                        key={p.idProveedor}
                                        type="button"
                                        onClick={() => seleccionarProveedor(p)}
                                        className="w-full text-left px-4 py-2.5 hover:bg-emerald-50 flex items-center justify-between gap-2 cursor-pointer"
                                    >
                                      <span className="font-medium text-slate-900 truncate">{p.razonSocial}</span>
                                      <span className="font-mono text-xs text-slate-500 shrink-0">RUC {p.ruc}</span>
                                    </button>
                                ))}
                              </div>
                          )}
                        </div>

                        <div className="min-w-0">
                          <label className="block text-base font-medium text-slate-700 mb-1">Destino *</label>
                          <input
                              type="text"
                              required
                              value={cabecera.destino}
                              onChange={(e) => setCabecera({ ...cabecera, destino: e.target.value })}
                              className="w-full px-4 py-3 rounded-xl border border-slate-300 text-base focus:outline-none focus:ring-2 focus:ring-[#064c32]"
                          />
                        </div>

                        <div className="min-w-0">
                          <label className="block text-base font-medium text-slate-700 mb-1">
                            {esOrdenCompra ? 'Factura / Guía de Remisión' : 'Doc. Sustento / Resolución'}
                          </label>
                          <input
                              type="text"
                              placeholder={esOrdenCompra ? 'Ej. Factura F001-230, Guía 001-89' : 'Ej. Acta de Donación, Premio'}
                              value={cabecera.referencia}
                              onChange={(e) => setCabecera({ ...cabecera, referencia: e.target.value })}
                              className="w-full px-4 py-3 rounded-xl border border-slate-300 text-base focus:outline-none focus:ring-2 focus:ring-[#064c32]"
                          />
                        </div>

                        <div className="min-w-0">
                          <label className="block text-base font-medium text-slate-700 mb-1">
                            {esOrdenCompra ? 'Modalidad / Mes Calendario' : 'Modalidad'}
                          </label>
                          <input
                              type="text"
                              placeholder={esOrdenCompra ? 'Ej. COMPRA - NOVIEMBRE, CRÉDITO' : 'Ej. Donación, Transferencia'}
                              value={cabecera.modalidad}
                              onChange={(e) => setCabecera({ ...cabecera, modalidad: e.target.value })}
                              className="w-full px-4 py-3 rounded-xl border border-slate-300 text-base focus:outline-none focus:ring-2 focus:ring-[#064c32]"
                          />
                        </div>

                        <div className="min-w-0">
                          <label className="block text-base font-medium text-slate-700 mb-1">Observaciones</label>
                          <input
                              type="text"
                              placeholder="Opcional"
                              value={cabecera.observaciones}
                              onChange={(e) => setCabecera({ ...cabecera, observaciones: e.target.value })}
                              className="w-full px-4 py-3 rounded-xl border border-slate-300 text-base focus:outline-none focus:ring-2 focus:ring-[#064c32]"
                          />
                        </div>
                      </div>

                      {/* Selector de productos (Buscador predictivo + Escáner USB) */}
                      <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3 min-w-0">
                        <p className="text-base font-semibold text-slate-800">Agregar Bienes al Ingreso</p>
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                          <div className="flex gap-2 min-w-0">
                            <div className="relative flex-1 min-w-0">
                              <ScanBarcode className="w-5 h-5 text-[#064c32] absolute left-3.5 top-3.5" />
                              <input
                                  type="text"
                                  placeholder="Escanear código de barras / QR y presionar Enter..."
                                  value={codigoEscaner}
                                  onChange={(e) => setCodigoEscaner(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') handleEscaner(e);
                                  }}
                                  className="w-full pl-11 pr-4 py-3 rounded-xl border-2 border-emerald-700/40 bg-white text-base focus:outline-none focus:border-[#064c32]"
                              />
                            </div>
                            <button
                                type="button"
                                onClick={handleEscaner}
                                className="shrink-0 px-4 py-3 rounded-xl bg-emerald-700 text-white text-base font-semibold hover:bg-emerald-800 cursor-pointer"
                            >
                              Añadir
                            </button>
                          </div>

                          <div ref={buscadorRef} className="relative min-w-0">
                            <div className="flex gap-2 min-w-0">
                              <div className="relative flex-1 min-w-0">
                                <Search className="w-5 h-5 text-slate-400 absolute left-3.5 top-3.5" />
                                <input
                                    type="text"
                                    placeholder="Buscar bien por nombre, código o cuenta contable..."
                                    value={busquedaProducto}
                                    onFocus={() => setMostrarSugerencias(true)}
                                    onChange={(e) => {
                                      setBusquedaProducto(e.target.value);
                                      setMostrarSugerencias(true);
                                    }}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') {
                                        e.preventDefault();
                                        if (sugerenciasProductos.length > 0) {
                                          seleccionarDesdeBuscador(sugerenciasProductos[0]);
                                        }
                                      }
                                    }}
                                    className="w-full pl-11 pr-10 py-3 rounded-xl border border-slate-300 bg-white text-base focus:outline-none focus:ring-2 focus:ring-[#064c32]"
                                />
                                {busquedaProducto && (
                                    <button
                                        type="button"
                                        onClick={() => setBusquedaProducto('')}
                                        className="absolute right-3 top-3.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                                        title="Limpiar búsqueda"
                                    >
                                      <X className="w-5 h-5" />
                                    </button>
                                )}
                              </div>
                              <button
                                  type="button"
                                  onClick={() => {
                                    if (sugerenciasProductos.length > 0) {
                                      seleccionarDesdeBuscador(sugerenciasProductos[0]);
                                    }
                                  }}
                                  className="shrink-0 inline-flex items-center gap-1.5 px-4 py-3 rounded-xl bg-[#064c32] text-white text-base font-semibold hover:bg-[#053b27] cursor-pointer"
                              >
                                <Plus className="w-5 h-5" /> Agregar
                              </button>
                            </div>

                            {mostrarSugerencias && (
                                <div className="absolute z-30 left-0 right-0 mt-1.5 bg-white rounded-xl border border-slate-200 shadow-xl max-h-72 overflow-y-auto divide-y divide-slate-100">
                                  {sugerenciasProductos.length === 0 ? (
                                      <div className="p-4 text-sm text-slate-500 text-center">
                                        No se encontraron bienes activos con "{busquedaProducto}".
                                      </div>
                                  ) : (
                                      sugerenciasProductos.map((p) => (
                                          <button
                                              key={p.idProducto}
                                              type="button"
                                              onClick={() => seleccionarDesdeBuscador(p)}
                                              className="w-full text-left px-4 py-3 hover:bg-emerald-50 transition-colors flex items-center justify-between gap-3 cursor-pointer"
                                          >
                                            <div className="min-w-0">
                                              <div className="font-semibold text-slate-900 truncate">{p.nombre}</div>
                                              <div className="text-xs text-slate-500 truncate">
                                    <span className="font-mono font-bold text-[#064c32]">
                                      {p.codigoInterno || `ID-${p.idProducto}`}
                                    </span>{' '}
                                                · Cta. {p.codigoCuenta || '—'} · {p.nombreUnidad}
                                                {p.perecible ? ' · Perecible' : ''}
                                              </div>
                                            </div>
                                            <span className="shrink-0 text-xs font-semibold px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700">
                                  Stock: {Number(p.stockGeneral).toFixed(2)}
                                </span>
                                          </button>
                                      ))
                                  )}
                                </div>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Tabla de detalle */}
                      <div className="overflow-x-auto border border-slate-200 rounded-xl">
                        <table className="w-full text-left border-collapse">
                          <thead>
                          <tr className="bg-slate-100 text-slate-700 text-sm uppercase">
                            <th className="py-3 px-4">Bien</th>
                            <th className="py-3 px-4 w-36">Cantidad *</th>
                            <th className="py-3 px-4 w-40">Costo Unit. (S/) *</th>
                            <th className="py-3 px-4 w-48">Fecha Vencimiento</th>
                            <th className="py-3 px-4 w-36 text-right">Subtotal</th>
                            <th className="py-3 px-4 w-16"></th>
                          </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200 text-base">
                          {items.length === 0 ? (
                              <tr>
                                <td colSpan={6} className="py-6 text-center text-slate-500">
                                  Aún no has agregado bienes a este ingreso.
                                </td>
                              </tr>
                          ) : (
                              items.map((it) => {
                                const sub = Number(it.cantidad || 0) * Number(it.costoUnitario || 0);
                                return (
                                    <tr key={it.idProducto}>
                                      <td className="py-3 px-4">
                                        <div className="font-semibold text-slate-900">{it.nombre}</div>
                                        <div className="text-sm text-slate-500">
                                          {it.codigoInterno} · {it.unidad}
                                          {it.perecible && (
                                              <span className="ml-2 px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-xs font-semibold">
                                      Perecible (exige fecha)
                                    </span>
                                          )}
                                        </div>
                                      </td>
                                      <td className="py-3 px-4">
                                        <input
                                            type="number"
                                            step="0.01"
                                            min="0.01"
                                            required
                                            value={it.cantidad}
                                            onChange={(e) => actualizarItem(it.idProducto, 'cantidad', e.target.value)}
                                            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-base"
                                        />
                                      </td>
                                      <td className="py-3 px-4">
                                        <input
                                            type="number"
                                            step="0.01"
                                            min="0"
                                            required
                                            value={it.costoUnitario}
                                            onChange={(e) => actualizarItem(it.idProducto, 'costoUnitario', e.target.value)}
                                            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-base"
                                        />
                                      </td>
                                      <td className="py-3 px-4">
                                        <input
                                            type="date"
                                            required={it.perecible}
                                            value={it.fechaVencimiento}
                                            onChange={(e) => actualizarItem(it.idProducto, 'fechaVencimiento', e.target.value)}
                                            className={`w-full px-3 py-2 rounded-lg border text-base ${
                                                it.perecible && !it.fechaVencimiento
                                                    ? 'border-amber-500 bg-amber-50'
                                                    : 'border-slate-300'
                                            }`}
                                        />
                                      </td>
                                      <td className="py-3 px-4 text-right font-semibold whitespace-nowrap">
                                        S/ {sub.toFixed(2)}
                                      </td>
                                      <td className="py-3 px-4 text-right">
                                        <button
                                            type="button"
                                            onClick={() => quitarItem(it.idProducto)}
                                            className="p-2 rounded-lg text-red-600 hover:bg-red-50 cursor-pointer"
                                            title="Quitar"
                                        >
                                          <Trash2 className="w-5 h-5" />
                                        </button>
                                      </td>
                                    </tr>
                                );
                              })
                          )}
                          </tbody>
                        </table>
                      </div>

                      <div className="flex justify-end">
                        <button
                            type="submit"
                            disabled={guardando}
                            className="inline-flex items-center gap-2 px-7 py-3.5 rounded-xl bg-[#064c32] hover:bg-[#053b27] disabled:opacity-60 text-white text-lg font-semibold cursor-pointer"
                        >
                          <Plus className="w-5 h-5" />
                          {guardando
                              ? 'Registrando Ingreso...'
                              : esOrdenCompra
                                  ? 'Registrar Ingreso por Orden de Compra'
                                  : 'Registrar Nota de Entrada (NEA)'}
                        </button>
                      </div>
                    </form>

                    {/* Historial de Ingresos */}
                    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col">
                      <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <h3 className="text-xl font-bold text-slate-900">Historial de Ingresos (O/C y NEA)</h3>
                        <div className="relative w-full sm:w-80">
                          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                          <input
                              type="text"
                              placeholder="Filtrar por Nº O/C, NEA, proveedor o referencia..."
                              value={filtroNea}
                              onChange={(e) => {
                                setFiltroNea(e.target.value);
                                pagNotas.reiniciarPagina();
                              }}
                              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#064c32]"
                          />
                        </div>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                          <thead>
                          <tr className="bg-[#064c32] text-white text-sm uppercase">
                            <th className="py-3.5 px-4">Documento</th>
                            <th className="py-3.5 px-4">Fecha y Hora</th>
                            <th className="py-3.5 px-4">Proveedor / Procedencia</th>
                            <th className="py-3.5 px-4">Ítems</th>
                            <th className="py-3.5 px-4 text-right">Total (S/)</th>
                            <th className="py-3.5 px-4 text-right">Acciones</th>
                          </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200 text-base">
                          {pagNotas.itemsPaginados.length === 0 ? (
                              <tr>
                                <td colSpan={6} className="py-8 text-center text-slate-500">
                                  {filtroNea.trim()
                                      ? 'No hay ingresos que coincidan con el filtro.'
                                      : 'Aún no existen ingresos registrados.'}
                                </td>
                              </tr>
                          ) : (
                              pagNotas.itemsPaginados.map((n) => {
                                const esOcFila = (n.numeroNea || '').toUpperCase().startsWith('OC-');
                                return (
                                    <tr key={n.idNotaEntrada} className="hover:bg-slate-50">
                                      <td className="py-3.5 px-4 whitespace-nowrap">
                                        <div className="font-mono font-bold text-[#064c32]">{n.numeroNea}</div>
                                        <span
                                            className={`inline-block mt-0.5 px-2 py-0.5 rounded text-[11px] font-bold ${
                                                esOcFila ? 'bg-blue-100 text-blue-800' : 'bg-amber-100 text-amber-800'
                                            }`}
                                        >
                                  {esOcFila ? 'ORDEN DE COMPRA' : 'NEA / DONACIÓN'}
                                </span>
                                      </td>
                                      <td className="py-3.5 px-4 whitespace-nowrap text-sm">
                                        {formatearFechaHora(n.fechaEmision)}
                                      </td>
                                      <td className="py-3.5 px-4">
                                        <div className="font-semibold">{n.procedencia}</div>
                                        <div className="text-sm text-slate-500">{n.referencia || n.modalidad || '—'}</div>
                                      </td>
                                      <td className="py-3.5 px-4">{n.cantidadItems} lote(s)</td>
                                      <td className="py-3.5 px-4 text-right font-bold whitespace-nowrap">
                                        S/ {Number(n.totalValorizado).toFixed(2)}
                                      </td>
                                      <td className="py-3.5 px-4 text-right space-x-2 whitespace-nowrap">
                                        <button
                                            type="button"
                                            onClick={() => setNeaActiva(n)}
                                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 text-sm font-medium hover:bg-slate-100 cursor-pointer"
                                        >
                                          <Eye className="w-4 h-4" /> Ver
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => imprimirDocumentoOficial(n)}
                                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-emerald-700/40 text-[#064c32] text-sm font-semibold hover:bg-emerald-50 cursor-pointer"
                                        >
                                          <Printer className="w-4 h-4" /> Imprimir
                                        </button>
                                      </td>
                                    </tr>
                                );
                              })
                          )}
                          </tbody>
                        </table>
                      </div>

                      <Paginacion
                          paginaActual={pagNotas.paginaActual}
                          totalPaginas={pagNotas.totalPaginas}
                          totalRegistros={pagNotas.totalRegistros}
                          porPagina={pagNotas.porPagina}
                          desde={pagNotas.desde}
                          hasta={pagNotas.hasta}
                          onCambiarPagina={pagNotas.irAPagina}
                          onCambiarPorPagina={pagNotas.cambiarPorPagina}
                      />
                    </div>
                  </div>
              )}

              {/* TAB 2: CONTROL DE LOTES Y VENCIMIENTOS */}
              {tab === 'lotes' && (
                  <div className="space-y-4">
                    <div className="flex flex-col lg:flex-row lg:items-center gap-4 bg-white p-4 rounded-2xl border border-slate-200">
                      <div className="relative flex-1 min-w-0">
                        <Search className="w-5 h-5 text-slate-400 absolute left-3.5 top-3" />
                        <input
                            type="text"
                            placeholder="Buscar lote por producto, código interno, Nº O/C o NEA, proveedor o #lote..."
                            value={filtroLote}
                            onChange={(e) => {
                              setFiltroLote(e.target.value);
                              pagLotes.reiniciarPagina();
                            }}
                            className="w-full pl-11 pr-4 py-2.5 rounded-xl border border-slate-300 text-base focus:outline-none focus:ring-2 focus:ring-[#064c32]"
                        />
                      </div>

                      <div className="flex flex-wrap items-center gap-4 shrink-0">
                        <label className="flex items-center gap-2 text-base font-medium cursor-pointer">
                          <input
                              type="checkbox"
                              checked={soloConStock}
                              onChange={(e) => {
                                setSoloConStock(e.target.checked);
                                pagLotes.reiniciarPagina();
                              }}
                              className="w-5 h-5 accent-[#064c32]"
                          />
                          Solo con stock
                        </label>

                        <label className="flex items-center gap-2 text-base font-medium cursor-pointer text-amber-800">
                          <input
                              type="checkbox"
                              checked={soloPorVencer}
                              onChange={(e) => {
                                setSoloPorVencer(e.target.checked);
                                pagLotes.reiniciarPagina();
                              }}
                              className="w-5 h-5 accent-amber-600"
                          />
                          <CalendarClock className="w-5 h-5" />
                          Por vencer (≤ 30d)
                        </label>
                      </div>
                    </div>

                    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col">
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                          <thead>
                          <tr className="bg-[#064c32] text-white text-sm uppercase">
                            <th className="py-3.5 px-4">Bien / Lote</th>
                            <th className="py-3.5 px-4">O/C o NEA / Proveedor</th>
                            <th className="py-3.5 px-4">Ingreso</th>
                            <th className="py-3.5 px-4">Vencimiento</th>
                            <th className="py-3.5 px-4 text-right">Restante / Inicial</th>
                            <th className="py-3.5 px-4 text-right">Costo Unit.</th>
                            <th className="py-3.5 px-4 text-right">Saldo (S/)</th>
                          </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200 text-base">
                          {pagLotes.itemsPaginados.length === 0 ? (
                              <tr>
                                <td colSpan={7} className="py-8 text-center text-slate-500">
                                  No hay lotes que coincidan con el filtro actual.
                                </td>
                              </tr>
                          ) : (
                              pagLotes.itemsPaginados.map((l) => {
                                const badge = obtenerEstadoVencimiento(l);
                                return (
                                    <tr key={l.idLote} className="hover:bg-slate-50">
                                      <td className="py-3.5 px-4">
                                        <div className="font-semibold text-slate-900">{l.nombreProducto}</div>
                                        <div className="text-sm text-slate-500 font-mono">
                                          Lote #{l.idLote} · {l.codigoInterno}
                                        </div>
                                      </td>
                                      <td className="py-3.5 px-4">
                                        <div className="font-mono text-sm font-bold text-[#064c32]">
                                          {l.numeroNea || l.documentoSustento || '—'}
                                        </div>
                                        <div className="text-sm text-slate-500">{l.proveedor || '—'}</div>
                                      </td>
                                      <td className="py-3.5 px-4 whitespace-nowrap">{formatearFecha(l.fechaIngreso)}</td>
                                      <td className="py-3.5 px-4 whitespace-nowrap">
                                        <div className="text-sm font-medium">{l.fechaVencimiento || '—'}</div>
                                        <span
                                            className={`inline-block mt-1 px-2.5 py-0.5 rounded-full text-xs font-semibold ${badge.clase}`}
                                        >
                                  {badge.texto}
                                </span>
                                      </td>
                                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                                        <span className="font-bold text-slate-900">{Number(l.cantidadRestante).toFixed(2)}</span>
                                        <span className="text-slate-400"> / {Number(l.cantidadInicial).toFixed(2)}</span>
                                      </td>
                                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                                        S/ {Number(l.costoUnitario).toFixed(2)}
                                      </td>
                                      <td className="py-3.5 px-4 text-right font-bold text-[#064c32] whitespace-nowrap">
                                        S/ {Number(l.valorizadoRestante).toFixed(2)}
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
                  </div>
              )}
            </>
        )}

        {/* Modal Detalle de Ingreso */}
        {neaActiva && (
            <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
              <div className="bg-white rounded-2xl max-w-3xl w-full p-6 shadow-xl space-y-5 max-h-[90vh] overflow-y-auto">
                <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                  <div>
                    <h3 className="text-2xl font-bold text-[#064c32]">
                      {(neaActiva.numeroNea || '').startsWith('OC-') ? 'Orden de Compra' : 'Nota de Entrada'} Nº{' '}
                      {neaActiva.numeroNea}
                    </h3>
                    <p className="text-sm text-slate-500">
                      Fecha: {formatearFechaHora(neaActiva.fechaEmision)} · Responsable: {neaActiva.responsableNombre}
                    </p>
                  </div>
                  <button
                      type="button"
                      onClick={() => setNeaActiva(null)}
                      className="p-2 rounded-lg hover:bg-slate-100 cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-base bg-slate-50 p-4 rounded-xl border border-slate-200">
                  <div><strong>Proveedor / Procedencia:</strong> {neaActiva.procedencia}</div>
                  <div><strong>Destino:</strong> {neaActiva.destino}</div>
                  <div><strong>Referencia / Sustento:</strong> {neaActiva.referencia || '—'}</div>
                  <div><strong>Modalidad:</strong> {neaActiva.modalidad || '—'}</div>
                </div>

                <table className="w-full text-left border-collapse text-base">
                  <thead>
                  <tr className="bg-[#064c32] text-white text-sm">
                    <th className="py-2.5 px-3">Código</th>
                    <th className="py-2.5 px-3">Bien / Cuenta</th>
                    <th className="py-2.5 px-3 text-right">Cant.</th>
                    <th className="py-2.5 px-3 text-right">P. Unit.</th>
                    <th className="py-2.5 px-3 text-right">Subtotal</th>
                  </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                  {neaActiva.items.map((it) => (
                      <tr key={it.idLote}>
                        <td className="py-2.5 px-3 font-mono text-sm">{it.codigoInterno}</td>
                        <td className="py-2.5 px-3">
                          <div className="font-semibold">{it.nombreProducto}</div>
                          <div className="text-xs text-slate-500">
                            Cta. {it.codigoCuenta || '—'} · {it.unidadMedida}
                            {it.fechaVencimiento ? ` · Vence: ${it.fechaVencimiento}` : ''}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-right">{Number(it.cantidadInicial).toFixed(2)}</td>
                        <td className="py-2.5 px-3 text-right">S/ {Number(it.costoUnitario).toFixed(2)}</td>
                        <td className="py-2.5 px-3 text-right font-semibold">S/ {Number(it.subtotal).toFixed(2)}</td>
                      </tr>
                  ))}
                  </tbody>
                </table>

                <div className="flex items-center justify-between border-t border-slate-200 pt-4">
                  <div className="text-xl font-bold text-[#064c32]">
                    Total Valorizado: S/ {Number(neaActiva.totalValorizado).toFixed(2)}
                  </div>
                  <div className="flex gap-3">
                    <button
                        type="button"
                        onClick={() => imprimirDocumentoOficial(neaActiva)}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#064c32] text-white text-base font-semibold hover:bg-[#053b27] cursor-pointer"
                    >
                      <Printer className="w-5 h-5" /> Imprimir Comprobante
                    </button>
                    <button
                        type="button"
                        onClick={() => setNeaActiva(null)}
                        className="px-5 py-2.5 rounded-xl border border-slate-300 text-base font-medium cursor-pointer"
                    >
                      Cerrar
                    </button>
                  </div>
                </div>
              </div>
            </div>
        )}
      </div>
  );
}