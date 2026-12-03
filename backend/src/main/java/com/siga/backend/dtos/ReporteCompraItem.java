package com.siga.backend.dtos;

import java.math.BigDecimal;
import java.time.LocalDateTime;

public record ReporteCompraItem(
        Integer idLote,
        String grupoOrden,
        LocalDateTime fecha,
        String ordenCompra,
        String calendario,
        Integer idProveedor,
        String proveedor,
        String codigoInterno,
        String articulo,
        String unidad,
        BigDecimal cantidad,
        BigDecimal precioUnitario,
        BigDecimal subtotal,
        BigDecimal totalOrden
) {}