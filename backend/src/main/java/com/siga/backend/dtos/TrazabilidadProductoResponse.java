package com.siga.backend.dtos;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

public record TrazabilidadProductoResponse(
        Integer idProducto,
        String codigoInterno,
        String codigoBarra,
        String nombreProducto,
        String marcaSerie,
        String tipoBien,
        String codigoCuenta,
        String nombreCuenta,
        String unidadMedida,
        String abreviaturaUnidad,
        Boolean perecible,
        Boolean activo,
        BigDecimal stockActual,
        BigDecimal stockMinimo,
        BigDecimal consumoMensualAprox,
        BigDecimal precioReferencial,
        BigDecimal valorizadoActualPeps,
        BigDecimal totalIngresadoHistorico,
        BigDecimal totalDespachadoHistorico,
        Integer totalLotesRegistrados,
        Integer lotesConStock,
        Integer totalPecosasAtendidas,
        List<LoteTraza> lotes,
        List<AreaConsumoTraza> consumoPorArea,
        List<SolicitudTraza> solicitudes,
        List<MovimientoTraza> lineaTiempo
) {
    public record LoteTraza(
            Integer idLote,
            String documentoIngreso,
            String tipoDocumento,
            String proveedor,
            LocalDateTime fechaIngreso,
            LocalDate fechaVencimiento,
            BigDecimal cantidadInicial,
            BigDecimal cantidadRestante,
            BigDecimal costoUnitario,
            BigDecimal valorizadoRestante,
            String estado
    ) {}

    public record AreaConsumoTraza(
            Integer idArea,
            String nombreArea,
            Long cantidadPecosas,
            BigDecimal cantidadTotalRecibida,
            BigDecimal valorTotalRecibido,
            LocalDateTime ultimaEntrega
    ) {}

    public record SolicitudTraza(
            Integer idPecosa,
            String numeroPecosa,
            String estadoPecosa,
            LocalDateTime fechaEmision,
            LocalDateTime fechaDespacho,
            String areaDestino,
            String solicitanteNombre,
            String almacenistaNombre,
            Integer idLoteConsumido,
            BigDecimal cantidadSolicitada,
            BigDecimal cantidadAtendida,
            BigDecimal precioUnitarioHistorico,
            BigDecimal subtotal
    ) {}

    public record MovimientoTraza(
            Integer idMovimiento,
            LocalDateTime fecha,
            String tipoMovimiento,
            String documentoReferencia,
            Integer idLote,
            String origenDestino,
            String responsable,
            BigDecimal cantidadEntrada,
            BigDecimal cantidadSalida,
            BigDecimal saldoCantidad,
            BigDecimal costoUnitario,
            BigDecimal costoTotal,
            BigDecimal saldoValorizado,
            String observacion
    ) {}
}