package com.siga.backend.controllers;

import com.siga.backend.dtos.TrazabilidadProductoResponse;
import com.siga.backend.services.TrazabilidadService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/trazabilidad")
@RequiredArgsConstructor
public class TrazabilidadController {

    private final TrazabilidadService trazabilidadService;

    @GetMapping("/producto/{idProducto}")
    @PreAuthorize("hasAnyAuthority('ROLE_ADMIN', 'ADMIN', 'ROLE_ALMACENERO', 'ALMACENERO', 'ROLE_ABASTECIMIENTO', 'ABASTECIMIENTO')")
    public ResponseEntity<TrazabilidadProductoResponse> obtenerPorProducto(@PathVariable Integer idProducto) {
        return ResponseEntity.ok(trazabilidadService.obtenerPorProducto(idProducto));
    }

    @GetMapping("/codigo/{codigo}")
    @PreAuthorize("hasAnyAuthority('ROLE_ADMIN', 'ADMIN', 'ROLE_ALMACENERO', 'ALMACENERO', 'ROLE_ABASTECIMIENTO', 'ABASTECIMIENTO')")
    public ResponseEntity<TrazabilidadProductoResponse> obtenerPorCodigo(@PathVariable String codigo) {
        return ResponseEntity.ok(trazabilidadService.obtenerPorCodigo(codigo));
    }
}