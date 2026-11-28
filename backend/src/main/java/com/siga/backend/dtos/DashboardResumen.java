package com.siga.backend.dtos;

import java.math.BigDecimal;
import java.util.List;

public record DashboardResumen(
        String rol,
        String nombreArea,
        String granularidad,
        Long totalProductosActivos,
        BigDecimal valorizacionTotalPeps,
        BigDecimal ingresosPeriodo,
        BigDecimal salidasPeriodo,
        Long stockCriticoCount,
        Long sinExistenciasCount,
        Long lotesPorVencerCount,
        Long pecosasPendientesAccion,
        Long pecosasEnProcesoTotal,
        Long pecosasDespachadasPeriodo,
        List<MesMovimientoResumen> evolucionMensual,
        List<ReporteCuentaResumen> distribucionCuentas,
        List<CuentaFiltroOption> cuentasDisponibles
) {
    public record MesMovimientoResumen(
            String mes,
            BigDecimal ingresos,
            BigDecimal salidas
    ) {}

    public record CuentaFiltroOption(
            String codigo,
            String nombre
    ) {}
}