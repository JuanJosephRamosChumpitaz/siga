package com.siga.backend.controllers;

import com.siga.backend.dtos.FirmaPerfilRequest;
import com.siga.backend.dtos.FirmaPerfilResponse;
import com.siga.backend.model.Persona;
import com.siga.backend.model.Usuario;
import com.siga.backend.repository.PersonaRepository;
import com.siga.backend.repository.UsuarioRepository;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/perfil")
@RequiredArgsConstructor
public class PerfilController {

    private static final int MAX_BASE64_LENGTH = 450_000; // ~330 KB

    private final UsuarioRepository usuarioRepository;
    private final PersonaRepository personaRepository;

    @GetMapping("/firma")
    @Transactional(readOnly = true)
    public ResponseEntity<FirmaPerfilResponse> obtenerMiFirma(Authentication authentication) {
        Persona persona = obtenerPersonaAutenticada(authentication.getName());
        return ResponseEntity.ok(toResponse(persona));
    }

    @PutMapping("/firma")
    @Transactional
    public ResponseEntity<FirmaPerfilResponse> guardarMiFirma(
            @Valid @RequestBody FirmaPerfilRequest request,
            Authentication authentication) {
        Persona persona = obtenerPersonaAutenticada(authentication.getName());
        String dataUrl = request.firmaImagen().trim();

        if (!dataUrl.startsWith("data:image/png;base64,")
                && !dataUrl.startsWith("data:image/jpeg;base64,")
                && !dataUrl.startsWith("data:image/webp;base64,")) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Formato de firma inválido. Usa PNG o JPG.");
        }
        if (dataUrl.length() > MAX_BASE64_LENGTH) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "La imagen de firma supera el tamaño permitido.");
        }

        persona.setFirmaImagen(dataUrl);
        personaRepository.save(persona);
        return ResponseEntity.ok(toResponse(persona));
    }

    @DeleteMapping("/firma")
    @Transactional
    public ResponseEntity<FirmaPerfilResponse> eliminarMiFirma(Authentication authentication) {
        Persona persona = obtenerPersonaAutenticada(authentication.getName());
        persona.setFirmaImagen(null);
        personaRepository.save(persona);
        return ResponseEntity.ok(toResponse(persona));
    }

    private Persona obtenerPersonaAutenticada(String username) {
        Usuario usuario = usuarioRepository.buscarPorUsername(username)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Usuario no encontrado"));
        if (usuario.getPersona() == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Tu usuario no tiene un registro de persona asociado");
        }
        return usuario.getPersona();
    }

    private FirmaPerfilResponse toResponse(Persona p) {
        String img = p.getFirmaImagen();
        boolean tiene = img != null && !img.isBlank();
        return new FirmaPerfilResponse(
                p.getId(),
                (p.getNombres() + " " + p.getApellidos()).trim(),
                p.getCargo(),
                p.getIdarea() != null ? p.getIdarea().getNombre() : "Sin área",
                tiene ? img : null,
                tiene
        );
    }
}
