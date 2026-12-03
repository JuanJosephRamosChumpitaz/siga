
package com.siga.backend.services;

import com.siga.backend.dtos.TrazabilidadProductoResponse;
import com.siga.backend.dtos.TrazabilidadProductoResponse.*;
import com.siga.backend.model.*;
import com.siga.backend.repository.*;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.*;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class TrazabilidadService {

    private final ProductoRepository productoRepository;
    private final LoteRepository loteRepository;
    private final PecosaDetalleRepository pecosaDetalleRepository;
    private final MovimientoKardexRepository movimientoKardexRepository;

    private static final ZoneId ZONA = ZoneId.of("America/Lima");

    @Transactional(readOnly = true)
    public TrazabilidadProductoResponse obtenerPorProducto(Integer idProducto) {
        Producto producto = productoRepository.findByIdWithDetails(idProducto)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND,
                        "Producto no encontrado"
                ));

        return construirRespuesta(producto);
    }

    @Transactional(readOnly = true)
    public TrazabilidadProductoResponse obtenerPorCodigo(String codigo) {
        String limpio = codigo.trim();

        Producto producto = productoRepository.buscarPorCodigoEscaneado(limpio)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND,
                        "No se encontró ningún bien con el código: " + limpio
                ));

        return construirRespuesta(producto);
    }

    private TrazabilidadProductoResponse construirRespuesta(Producto p) {
        Integer idProducto = p.getId();

        // 1. Lotes históricos
        List<Lote> lotesEntidad = loteRepository.findByProductoIdWithDetails(idProducto);

        List<LoteTraza> lotesDto = lotesEntidad.stream()
                .map(l -> {
                    BigDecimal ini = nz(l.getCantidadInicial());
                    BigDecimal rest = nz(l.getCantidadRestante());
                    BigDecimal pu = nz(l.getCostoUnitario());

                    BigDecimal valRest = rest.multiply(pu)
                            .setScale(2, RoundingMode.HALF_UP);

                    String doc = resolverDocumentoLote(l);
                    String tipoDoc = resolverTipoDocumentoLote(l, doc);
                    String prov = resolverProveedorLote(l);

                    LocalDateTime fechaIng = l.getFechaIngreso() != null
                            ? LocalDateTime.ofInstant(l.getFechaIngreso(), ZONA)
                            : null;

                    return new LoteTraza(
                            l.getId(),
                            doc,
                            tipoDoc,
                            prov,
                            fechaIng,
                            l.getFechaVencimiento(),
                            ini,
                            rest,
                            pu,
                            valRest,
                            l.getEstado() != null ? l.getEstado().name() : ""
                    );
                })
                .toList();

        BigDecimal totalIngresado = lotesEntidad.stream()
                .map(l -> nz(l.getCantidadInicial()))
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .setScale(2, RoundingMode.HALF_UP);

        int lotesConStock = (int) lotesEntidad.stream()
                .filter(l -> nz(l.getCantidadRestante()).compareTo(BigDecimal.ZERO) > 0)
                .count();

        BigDecimal valorizadoActual = loteRepository
                .calcularSaldoValorizadoPorProducto(idProducto)
                .setScale(2, RoundingMode.HALF_UP);

        // 2. PECOSAs y solicitantes
        List<PecosaDetalle> detallesPecosa =
                pecosaDetalleRepository.findByProductoIdWithPecosa(idProducto);

        List<SolicitudTraza> solicitudesDto = detallesPecosa.stream()
                .map(d -> {
                    Pecosa pec = d.getIdpecosa();

                    BigDecimal cantSol = nz(d.getCantidadSolicitada());
                    BigDecimal cantAt = nz(d.getCantidadAtendida());
                    BigDecimal pu = nz(d.getPrecioUnitarioHistorico());

                    BigDecimal sub = cantAt.multiply(pu)
                            .setScale(2, RoundingMode.HALF_UP);

                    LocalDateTime fechaEm = pec.getFechaEmision() != null
                            ? LocalDateTime.ofInstant(pec.getFechaEmision(), ZONA)
                            : null;

                    return new SolicitudTraza(
                            pec.getId(),
                            pec.getNumeroPecosa(),
                            pec.getEstado(),
                            fechaEm,
                            pec.getFechaDespacho(),
                            pec.getIdarea() != null
                                    ? pec.getIdarea().getNombre()
                                    : "Sin área",
                            nombrePersona(pec.getIdpersonaSolicitante()),
                            nombrePersona(pec.getIdpersonaAlmacenista()),
                            d.getIdlote() != null ? d.getIdlote().getId() : null,
                            cantSol,
                            cantAt,
                            pu,
                            sub
                    );
                })
                .toList();

        // Solo despachos efectivos para métricas de destino
        List<PecosaDetalle> despachados = detallesPecosa.stream()
                .filter(d ->
                        "DESPACHADA".equals(d.getIdpecosa().getEstado())
                                && nz(d.getCantidadAtendida()).compareTo(BigDecimal.ZERO) > 0
                )
                .toList();

        BigDecimal totalDespachado = despachados.stream()
                .map(d -> nz(d.getCantidadAtendida()))
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .setScale(2, RoundingMode.HALF_UP);

        int totalPecosasAtendidas = (int) despachados.stream()
                .map(d -> d.getIdpecosa().getId())
                .distinct()
                .count();

        // Agrupar consumo por área destino
        Map<Integer, List<PecosaDetalle>> porArea = despachados.stream()
                .filter(d -> d.getIdpecosa().getIdarea() != null)
                .collect(Collectors.groupingBy(
                        d -> d.getIdpecosa().getIdarea().getId()
                ));

        List<AreaConsumoTraza> consumoPorArea = porArea.entrySet().stream()
                .map(entry -> {
                    List<PecosaDetalle> lista = entry.getValue();
                    Area area = lista.get(0).getIdpecosa().getIdarea();

                    long cantPecosas = lista.stream()
                            .map(d -> d.getIdpecosa().getId())
                            .distinct()
                            .count();

                    BigDecimal cantTotal = lista.stream()
                            .map(d -> nz(d.getCantidadAtendida()))
                            .reduce(BigDecimal.ZERO, BigDecimal::add)
                            .setScale(2, RoundingMode.HALF_UP);

                    BigDecimal valTotal = lista.stream()
                            .map(d -> nz(d.getCantidadAtendida())
                                    .multiply(nz(d.getPrecioUnitarioHistorico())))
                            .reduce(BigDecimal.ZERO, BigDecimal::add)
                            .setScale(2, RoundingMode.HALF_UP);

                    LocalDateTime ultima = lista.stream()
                            .map(d -> {
                                Pecosa pec = d.getIdpecosa();

                                if (pec.getFechaDespacho() != null) {
                                    return pec.getFechaDespacho();
                                }

                                return pec.getFechaEmision() != null
                                        ? LocalDateTime.ofInstant(pec.getFechaEmision(), ZONA)
                                        : null;
                            })
                            .filter(Objects::nonNull)
                            .max(LocalDateTime::compareTo)
                            .orElse(null);

                    return new AreaConsumoTraza(
                            area.getId(),
                            area.getNombre(),
                            cantPecosas,
                            cantTotal,
                            valTotal,
                            ultima
                    );
                })
                .sorted(Comparator.comparing(
                        AreaConsumoTraza::cantidadTotalRecibida
                ).reversed())
                .toList();

        // 3. Línea de tiempo unificada: Kardex completo
        List<MovimientoKardex> movs =
                movimientoKardexRepository.findByProductoAndRangoFecha(
                        idProducto,
                        LocalDateTime.of(2000, 1, 1, 0, 0),
                        LocalDateTime.of(2100, 12, 31, 23, 59, 59)
                );

        List<MovimientoTraza> lineaTiempo = new ArrayList<>();

        for (int i = movs.size() - 1; i >= 0; i--) {
            MovimientoKardex m = movs.get(i);

            boolean esEntrada =
                    "ENTRADA".equals(m.getTipoMovimiento())
                            || "AJUSTE_POSITIVO".equals(m.getTipoMovimiento());

            String origenDestino = m.getArea() != null
                    ? m.getArea().getNombre()
                    : (m.getProveedor() != null
                    ? m.getProveedor().getRazonSocial()
                    : m.getObservacion());

            String responsable = m.getSolicitante() != null
                    ? nombrePersona(m.getSolicitante())
                    : (m.getUsuarioRegistro() != null
                    ? m.getUsuarioRegistro().getUsername()
                    : "—");

            lineaTiempo.add(new MovimientoTraza(
                    m.getIdMovimiento(),
                    m.getFecha(),
                    m.getTipoMovimiento(),
                    m.getDocumentoReferencia(),
                    m.getLote() != null ? m.getLote().getId() : null,
                    origenDestino != null && !origenDestino.isBlank()
                            ? origenDestino
                            : "—",
                    responsable,
                    esEntrada ? nz(m.getCantidad()) : BigDecimal.ZERO,
                    esEntrada ? BigDecimal.ZERO : nz(m.getCantidad()),
                    nz(m.getSaldoCantidad()),
                    nz(m.getCostoUnitario()),
                    nz(m.getCostoTotal()),
                    nz(m.getSaldoValorizado()),
                    m.getObservacion()
            ));
        }

        Categoria cat = p.getIdcategoria();
        Unidad uni = p.getIdunidad();

        return new TrazabilidadProductoResponse(
                idProducto,
                p.getCodigoInterno(),
                p.getCodigoBarra(),
                p.getNombre(),
                p.getMarcaSerie(),
                p.getTipoBien(),
                cat != null ? cat.getCodigo() : p.getCuenta(),
                cat != null ? cat.getNombre() : "Sin cuenta",
                uni != null ? uni.getNombre() : "Unidad",
                uni != null ? uni.getAbreviatura() : "",
                p.getPerecible(),
                p.getActivo(),
                nz(p.getStockGeneral()),
                nz(p.getStockMinimo()),
                nz(p.getConsumoMensualAprox()),
                nz(p.getPrecioUnidad()),
                valorizadoActual,
                totalIngresado,
                totalDespachado,
                lotesDto.size(),
                lotesConStock,
                totalPecosasAtendidas,
                lotesDto,
                consumoPorArea,
                solicitudesDto,
                lineaTiempo
        );
    }

    private BigDecimal nz(BigDecimal val) {
        return val != null
                ? val.setScale(2, RoundingMode.HALF_UP)
                : BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
    }

    private String nombrePersona(Persona persona) {
        if (persona == null) {
            return "—";
        }

        return (persona.getNombres() + " " + persona.getApellidos()).trim();
    }

    private String resolverDocumentoLote(Lote l) {
        if (l.getNotaEntrada() != null
                && l.getNotaEntrada().getNumeroNea() != null) {
            return l.getNotaEntrada().getNumeroNea();
        }

        if (l.getDocumentoSustento() != null
                && !l.getDocumentoSustento().isBlank()) {
            return l.getDocumentoSustento();
        }

        return "LOTE-" + l.getId();
    }

    private String resolverTipoDocumentoLote(Lote l, String doc) {
        if ("AJUSTE INVENTARIO FÍSICO".equalsIgnoreCase(l.getProveedor())) {
            return "AJUSTE INV.";
        }

        if (doc.toUpperCase().startsWith("OC-")) {
            return "ORDEN DE COMPRA";
        }

        if (doc.toUpperCase().startsWith("NEA-")) {
            return "NEA / DONACIÓN";
        }

        return "INGRESO HISTÓRICO";
    }

    private String resolverProveedorLote(Lote l) {
        if (l.getProveedorEntidad() != null
                && l.getProveedorEntidad().getRazonSocial() != null) {
            return l.getProveedorEntidad().getRazonSocial();
        }

        if (l.getNotaEntrada() != null) {
            if (l.getNotaEntrada().getProveedor() != null) {
                return l.getNotaEntrada().getProveedor().getRazonSocial();
            }

            if (l.getNotaEntrada().getProcedencia() != null) {
                return l.getNotaEntrada().getProcedencia();
            }
        }

        return l.getProveedor() != null && !l.getProveedor().isBlank()
                ? l.getProveedor()
                : "—";
    }
}
