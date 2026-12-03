
package com.siga.backend.services;

import com.siga.backend.dtos.*;
import com.siga.backend.model.Lote;
import com.siga.backend.model.MovimientoKardex;
import com.siga.backend.model.Producto;
import com.siga.backend.repository.AuditoriaRepository;
import com.siga.backend.repository.LoteRepository;
import com.siga.backend.repository.MovimientoKardexRepository;
import com.siga.backend.repository.ProductoRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.TextStyle;
import java.util.*;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class ReporteService {

    private final ProductoRepository productoRepository;
    private final LoteRepository loteRepository;
    private final MovimientoKardexRepository movimientoKardexRepository;
    private final AuditoriaRepository auditoriaRepository;

    private static final ZoneId ZONA = ZoneId.of("America/Lima");

    private static final List<String> MESES_ES = List.of(
            "ENERO", "FEBRERO", "MARZO", "ABRIL", "MAYO", "JUNIO",
            "JULIO", "AGOSTO", "SETIEMBRE", "SEPTIEMBRE", "OCTUBRE",
            "NOVIEMBRE", "DICIEMBRE"
    );

    @Transactional(readOnly = true)
    public List<ReporteInventarioValorizadoItem> inventarioValorizado() {
        List<Producto> productos = productoRepository.findActivosWithDetails();
        Map<Integer, BigDecimal> valorPorProducto = mapearValorizadoPorProducto();

        return productos.stream().map(p -> new ReporteInventarioValorizadoItem(
                p.getId(),
                p.getCodigoInterno(),
                p.getNombre(),
                p.getMarcaSerie(),
                p.getIdcategoria() != null ? p.getIdcategoria().getCodigo() : p.getCuenta(),
                p.getIdcategoria() != null ? p.getIdcategoria().getNombre() : "Sin cuenta",
                p.getIdunidad() != null ? p.getIdunidad().getNombre() : "",
                p.getStockGeneral(),
                p.getStockMinimo(),
                p.getPrecioUnidad(),
                valorPorProducto.getOrDefault(p.getId(), BigDecimal.ZERO)
                        .setScale(2, RoundingMode.HALF_UP)
        )).toList();
    }

    @Transactional(readOnly = true)
    public List<ReporteCuentaResumen> resumenPorCuentaContable() {
        List<ReporteInventarioValorizadoItem> items = inventarioValorizado();

        Map<String, List<ReporteInventarioValorizadoItem>> grupos = items.stream()
                .collect(Collectors.groupingBy(
                        i -> (i.codigoCuenta() != null ? i.codigoCuenta() : "SIN-CTA")
                                + "||"
                                + (i.nombreCuenta() != null ? i.nombreCuenta() : "Sin cuenta"),
                        TreeMap::new,
                        Collectors.toList()
                ));

        List<ReporteCuentaResumen> resultado = new ArrayList<>();

        for (Map.Entry<String, List<ReporteInventarioValorizadoItem>> entry : grupos.entrySet()) {
            String[] partes = entry.getKey().split("\\|\\|", 2);
            List<ReporteInventarioValorizadoItem> lista = entry.getValue();

            BigDecimal stockTotal = lista.stream()
                    .map(ReporteInventarioValorizadoItem::stockGeneral)
                    .reduce(BigDecimal.ZERO, BigDecimal::add)
                    .setScale(2, RoundingMode.HALF_UP);

            BigDecimal valorTotal = lista.stream()
                    .map(ReporteInventarioValorizadoItem::valorTotalPeps)
                    .reduce(BigDecimal.ZERO, BigDecimal::add)
                    .setScale(2, RoundingMode.HALF_UP);

            resultado.add(new ReporteCuentaResumen(
                    partes[0],
                    partes.length > 1 ? partes[1] : "",
                    (long) lista.size(),
                    stockTotal,
                    valorTotal
            ));
        }

        return resultado;
    }

    @Transactional(readOnly = true)
    public List<ReporteConsumoArea> consumoPorArea(LocalDate desde, LocalDate hasta) {
        LocalDateTime fechaDesde = desde != null
                ? desde.atStartOfDay()
                : LocalDateTime.of(2000, 1, 1, 0, 0);

        LocalDateTime fechaHasta = hasta != null
                ? hasta.atTime(23, 59, 59)
                : LocalDateTime.of(2100, 12, 31, 23, 59, 59);

        List<MovimientoKardex> salidas = movimientoKardexRepository
                .findAllByRangoFecha(fechaDesde, fechaHasta)
                .stream()
                .filter(m -> "SALIDA".equals(m.getTipoMovimiento()) && m.getArea() != null)
                .toList();

        Map<Integer, List<MovimientoKardex>> porArea = salidas.stream()
                .collect(Collectors.groupingBy(m -> m.getArea().getId()));

        return porArea.entrySet().stream().map(e -> {
            List<MovimientoKardex> movs = e.getValue();
            String nombreArea = movs.get(0).getArea().getNombre();

            long totalPecosas = movs.stream()
                    .map(m -> m.getPecosa() != null
                            ? m.getPecosa().getId()
                            : m.getIdMovimiento())
                    .distinct()
                    .count();

            BigDecimal unidades = movs.stream()
                    .map(MovimientoKardex::getCantidad)
                    .reduce(BigDecimal.ZERO, BigDecimal::add)
                    .setScale(2, RoundingMode.HALF_UP);

            BigDecimal valor = movs.stream()
                    .map(MovimientoKardex::getCostoTotal)
                    .reduce(BigDecimal.ZERO, BigDecimal::add)
                    .setScale(2, RoundingMode.HALF_UP);

            return new ReporteConsumoArea(
                    e.getKey(),
                    nombreArea,
                    totalPecosas,
                    unidades,
                    valor
            );

        }).sorted(Comparator.comparing(
                ReporteConsumoArea::valorTotalConsumido
        ).reversed()).toList();
    }

    @Transactional(readOnly = true)
    public List<AuditoriaResponse> listarAuditoria() {
        return auditoriaRepository.findAllWithUsuarioOrderByFechaDesc().stream()
                .limit(250)
                .map(a -> new AuditoriaResponse(
                        a.getIdAuditoria(),
                        a.getFecha(),
                        a.getUsuario() != null ? a.getUsuario().getUsername() : "sistema",
                        a.getModulo(),
                        a.getAccion(),
                        a.getEntidad(),
                        a.getEntidadId(),
                        a.getDetalle()
                ))
                .toList();
    }

    // =========================================================
    // REPORTE DE COMPRAS EFECTUADAS
    // =========================================================

    @Transactional(readOnly = true)
    public List<ReporteCompraItem> comprasEfectuadas(
            LocalDate desde,
            LocalDate hasta,
            Integer idProveedor
    ) {
        LocalDateTime fechaDesde = desde != null
                ? desde.atStartOfDay()
                : LocalDateTime.of(2000, 1, 1, 0, 0);

        LocalDateTime fechaHasta = hasta != null
                ? hasta.atTime(23, 59, 59)
                : LocalDateTime.of(2100, 12, 31, 23, 59, 59);

        List<Lote> lotesFiltrados = loteRepository.findAllWithDetails().stream()
                .filter(l -> !"AJUSTE INVENTARIO FÍSICO".equalsIgnoreCase(l.getProveedor()))
                .filter(l -> {
                    LocalDateTime f = resolverFechaLote(l);

                    return f != null
                            && !f.isBefore(fechaDesde)
                            && !f.isAfter(fechaHasta);
                })
                .filter(l -> {
                    if (idProveedor == null) {
                        return true;
                    }

                    if (l.getProveedorEntidad() != null
                            && idProveedor.equals(l.getProveedorEntidad().getIdProveedor())) {
                        return true;
                    }

                    return l.getNotaEntrada() != null
                            && l.getNotaEntrada().getProveedor() != null
                            && idProveedor.equals(
                            l.getNotaEntrada().getProveedor().getIdProveedor()
                    );
                })
                .sorted(Comparator
                        .comparing(
                                this::resolverFechaLote,
                                Comparator.nullsLast(Comparator.naturalOrder())
                        )
                        .thenComparing(l ->
                                l.getNotaEntrada() != null
                                        ? l.getNotaEntrada().getIdNotaEntrada()
                                        : 0
                        )
                        .thenComparing(Lote::getId)
                )
                .toList();

        Map<String, BigDecimal> totalesPorGrupo = new LinkedHashMap<>();

        for (Lote l : lotesFiltrados) {
            String grupo = resolverGrupoCompra(l);

            BigDecimal cant = l.getCantidadInicial() != null
                    ? l.getCantidadInicial()
                    : BigDecimal.ZERO;

            BigDecimal pu = l.getCostoUnitario() != null
                    ? l.getCostoUnitario()
                    : BigDecimal.ZERO;

            BigDecimal sub = cant.multiply(pu)
                    .setScale(2, RoundingMode.HALF_UP);

            totalesPorGrupo.merge(grupo, sub, BigDecimal::add);
        }

        Locale esPe = Locale.forLanguageTag("es-PE");

        return lotesFiltrados.stream().map(l -> {
            LocalDateTime fecha = resolverFechaLote(l);

            String grupo = resolverGrupoCompra(l);
            String ordenCompra = resolverOrdenCompra(l);
            String calendario = resolverMesCalendario(l, fecha, esPe);

            Integer provId = l.getProveedorEntidad() != null
                    ? l.getProveedorEntidad().getIdProveedor()
                    : (l.getNotaEntrada() != null
                    && l.getNotaEntrada().getProveedor() != null
                    ? l.getNotaEntrada().getProveedor().getIdProveedor()
                    : null);

            String proveedor = resolverNombreProveedor(l);

            BigDecimal cant = (
                    l.getCantidadInicial() != null
                            ? l.getCantidadInicial()
                            : BigDecimal.ZERO
            ).setScale(2, RoundingMode.HALF_UP);

            BigDecimal pu = (
                    l.getCostoUnitario() != null
                            ? l.getCostoUnitario()
                            : BigDecimal.ZERO
            ).setScale(2, RoundingMode.HALF_UP);

            BigDecimal subtotal = cant.multiply(pu)
                    .setScale(2, RoundingMode.HALF_UP);

            BigDecimal totalOrden = totalesPorGrupo
                    .getOrDefault(grupo, BigDecimal.ZERO)
                    .setScale(2, RoundingMode.HALF_UP);

            Producto p = l.getIdproducto();

            return new ReporteCompraItem(
                    l.getId(),
                    grupo,
                    fecha,
                    ordenCompra,
                    calendario,
                    provId,
                    proveedor,
                    p.getCodigoInterno(),
                    p.getNombre(),
                    p.getIdunidad() != null
                            ? p.getIdunidad().getNombre().toUpperCase()
                            : "UNIDAD",
                    cant,
                    pu,
                    subtotal,
                    totalOrden
            );
        }).toList();
    }

    // =========================================================
    // MÉTODOS AUXILIARES DEL REPORTE DE COMPRAS
    // =========================================================

    private LocalDateTime resolverFechaLote(Lote l) {
        if (l.getNotaEntrada() != null
                && l.getNotaEntrada().getFechaEmision() != null) {
            return l.getNotaEntrada().getFechaEmision();
        }

        return l.getFechaIngreso() != null
                ? LocalDateTime.ofInstant(l.getFechaIngreso(), ZONA)
                : null;
    }

    private String resolverGrupoCompra(Lote l) {
        if (l.getNotaEntrada() != null) {
            return "NEA-" + l.getNotaEntrada().getIdNotaEntrada();
        }

        String doc = resolverOrdenCompra(l);
        String prov = resolverNombreProveedor(l);

        LocalDate d = l.getFechaIngreso() != null
                ? l.getFechaIngreso().atZone(ZONA).toLocalDate()
                : LocalDate.now(ZONA);

        return "DOC-" + d + "-" + doc + "-" + prov;
    }

    private String resolverOrdenCompra(Lote l) {
        if (l.getNotaEntrada() != null) {
            if (l.getNotaEntrada().getReferencia() != null
                    && !l.getNotaEntrada().getReferencia().isBlank()) {
                return l.getNotaEntrada().getReferencia().trim();
            }

            return l.getNotaEntrada().getNumeroNea();
        }

        if (l.getDocumentoSustento() != null
                && !l.getDocumentoSustento().isBlank()) {
            return l.getDocumentoSustento().trim();
        }

        return "LOTE-" + l.getId();
    }

    private String resolverMesCalendario(
            Lote l,
            LocalDateTime fecha,
            Locale esPe
    ) {
        if (l.getNotaEntrada() != null) {
            String mod = l.getNotaEntrada().getModalidad();

            if (mod != null) {
                String upper = mod.toUpperCase();

                for (String mes : MESES_ES) {
                    if (upper.contains(mes)) {
                        return mes;
                    }
                }
            }
        }

        if (fecha == null) {
            return "—";
        }

        return fecha.getMonth()
                .getDisplayName(TextStyle.FULL, esPe)
                .toUpperCase();
    }

    private String resolverNombreProveedor(Lote l) {
        if (l.getProveedorEntidad() != null
                && l.getProveedorEntidad().getRazonSocial() != null) {
            return l.getProveedorEntidad().getRazonSocial();
        }

        if (l.getNotaEntrada() != null) {
            if (l.getNotaEntrada().getProveedor() != null) {
                return l.getNotaEntrada().getProveedor().getRazonSocial();
            }

            if (l.getNotaEntrada().getProcedencia() != null
                    && !l.getNotaEntrada().getProcedencia().isBlank()) {
                return l.getNotaEntrada().getProcedencia();
            }
        }

        return (l.getProveedor() != null && !l.getProveedor().isBlank())
                ? l.getProveedor()
                : "SIN PROVEEDOR";
    }

    // =========================================================
    // MÉTODOS AUXILIARES GENERALES
    // =========================================================

    private Map<Integer, BigDecimal> mapearValorizadoPorProducto() {
        Map<Integer, BigDecimal> mapa = new HashMap<>();

        for (Lote l : loteRepository.findAllWithDetails()) {
            if (l.getCantidadRestante() == null
                    || l.getCantidadRestante().compareTo(BigDecimal.ZERO) <= 0) {
                continue;
            }

            BigDecimal val = l.getCantidadRestante()
                    .multiply(l.getCostoUnitario());

            mapa.merge(l.getIdproducto().getId(), val, BigDecimal::add);
        }

        return mapa;
    }
}
