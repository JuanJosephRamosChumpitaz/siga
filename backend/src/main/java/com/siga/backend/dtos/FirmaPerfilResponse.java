package com.siga.backend.dtos;

public record FirmaPerfilResponse(
        Integer idPersona,
        String nombreCompleto,
        String cargo,
        String nombreArea,
        String firmaImagen,
        Boolean tieneFirma
) {}