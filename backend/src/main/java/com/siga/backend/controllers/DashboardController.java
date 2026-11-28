package com.siga.backend.controllers;

import com.siga.backend.dtos.DashboardResumen;
import com.siga.backend.services.DashboardService;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import java.time.LocalDate;

@RestController
@RequestMapping("/api/dashboard")
@RequiredArgsConstructor
public class DashboardController {

    private final DashboardService dashboardService;

    @GetMapping("/resumen")
    public ResponseEntity<DashboardResumen> obtenerResumen(
            Authentication authentication,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate desde,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate hasta,
            @RequestParam(required = false, defaultValue = "TODOS") String turno,
            @RequestParam(required = false, defaultValue = "TODAS") String codigoCuenta,
            @RequestParam(required = false, defaultValue = "TODOS") String tipoMovimiento,
            @RequestParam(required = false, defaultValue = "30") Integer diasVencimiento
    ) {
        return ResponseEntity.ok(
                dashboardService.obtenerResumen(
                        authentication.getName(),
                        desde,
                        hasta,
                        turno,
                        codigoCuenta,
                        tipoMovimiento,
                        diasVencimiento
                )
        );
    }
}