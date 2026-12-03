package com.siga.backend.dtos;

import jakarta.validation.constraints.NotBlank;

public record FirmaPerfilRequest(
        @NotBlank(message = "La imagen de firma es obligatoria")
        String firmaImagen
) {}