package com.siga.backend.services;

import com.siga.backend.dtos.DashboardResumen;
import com.siga.backend.dtos.PecosaResponse;
import com.siga.backend.dtos.ReporteCuentaResumen;
import com.siga.backend.model.Lote;
import com.siga.backend.model.MovimientoKardex;
import com.siga.backend.model.Producto;
import com.siga.backend.model.Usuario;
import com.siga.backend.repository.LoteRepository;
import com.siga.backend.repository.MovimientoKardexRepository;
import com.siga.backend.repository.ProductoRepository;
import com.siga.backend.repository.UsuarioRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.time.format.DateTimeFormatter;
import java.time.format.TextStyle;
import java.time.temporal.ChronoUnit;
import java.util.*;

@Service
@RequiredArgsConstructor
public class DashboardService {

    private final UsuarioRepository usuarioRepository;
    private final ProductoRepository productoRepository;
    private final LoteRepository loteRepository;
    private final MovimientoKardexRepository movimientoKardexRepository;
    private final PecosaService pecosaService;

    @Transactional(readOnly = true)
    public DashboardResumen obtenerResumen(
            String username,
            LocalDate desde,
            LocalDate hasta,
            String turno,
            String codigoCuenta,
            String tipoMovimiento,
            Integer diasVencimiento
    ) {
        Usuario usuario = usuarioRepository.buscarPorUsername(username)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Usuario no encontrado"));

        String rol = usuario.getRol() != null
                ? usuario.getRol().getNombre().replace("ROLE_", "").toUpperCase()
                : "SOLICITANTE";

        String nombreArea = (usuario.getPersona() != null && usuario.getPersona().getIdarea() != null)
                ? usuario.getPersona().getIdarea().getNombre()
                : "IESTP Cañete";

        String cuentaFiltro = (codigoCuenta != null && !codigoCuenta.isBlank() && !"TODAS".equalsIgnoreCase(codigoCuenta))
                ? codigoCuenta.trim()
                : null;
        String turnoNorm = (turno != null && !turno.isBlank()) ? turno.trim().toUpperCase() : "TODOS";
        String tipoNorm = (tipoMovimiento != null && !tipoMovimiento.isBlank()) ? tipoMovimiento.trim().toUpperCase() : "TODOS";
        int diasAlerta = (diasVencimiento != null && diasVencimiento > 0) ? diasVencimiento : 30;

        LocalDate fechaHasta = hasta != null ? hasta : LocalDate.now();
        LocalDate fechaDesde = desde != null ? desde : fechaHasta.withDayOfMonth(1);
        if (fechaDesde.isAfter(fechaHasta)) {
            LocalDate tmp = fechaDesde;
            fechaDesde = fechaHasta;
            fechaHasta = tmp;
        }

        // Productos activos y catálogo de cuentas disponibles para el filtro
        List<Producto> todosActivos = productoRepository.findAll().stream()
                .filter(p -> Boolean.TRUE.equals(p.getActivo()))
                .toList();

        Map<String, String> mapaCuentas = new TreeMap<>();
        for (Producto p : todosActivos) {
            String cod = resolverCodigoCuenta(p);
            String nom = resolverNombreCuenta(p);
            mapaCuentas.putIfAbsent(cod, nom);
        }
        List<DashboardResumen.CuentaFiltroOption> cuentasDisponibles = mapaCuentas.entrySet().stream()
                .map(e -> new DashboardResumen.CuentaFiltroOption(e.getKey(), e.getValue()))
                .toList();

        List<Producto> activosFiltrados = cuentaFiltro == null
                ? todosActivos
                : todosActivos.stream().filter(p -> cuentaFiltro.equalsIgnoreCase(resolverCodigoCuenta(p))).toList();

        long totalActivos = activosFiltrados.size();
        long stockCritico = activosFiltrados.stream()
                .filter(p -> p.getStockGeneral().compareTo(BigDecimal.ZERO) > 0
                        && p.getStockGeneral().compareTo(p.getStockMinimo()) <= 0)
                .count();
        long sinExistencias = activosFiltrados.stream()
                .filter(p -> p.getStockGeneral().compareTo(BigDecimal.ZERO) <= 0)
                .count();

        // Lotes vigentes y distribución por cuenta contable (ordenada de mayor a menor valor)
        LocalDate limiteVencimiento = LocalDate.now().plusDays(diasAlerta);
        List<Lote> lotesVigentes = loteRepository.findAllWithDetails().stream()
                .filter(l -> l.getCantidadRestante() != null && l.getCantidadRestante().compareTo(BigDecimal.ZERO) > 0)
                .filter(l -> cuentaFiltro == null || cuentaFiltro.equalsIgnoreCase(resolverCodigoCuenta(l.getIdproducto())))
                .toList();

        BigDecimal valorizacionTotal = lotesVigentes.stream()
                .map(l -> l.getCantidadRestante().multiply(l.getCostoUnitario()))
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .setScale(2, RoundingMode.HALF_UP);

        long lotesPorVencer = lotesVigentes.stream()
                .filter(l -> Boolean.TRUE.equals(l.getIdproducto().getPerecible())
                        && l.getFechaVencimiento() != null
                        && !l.getFechaVencimiento().isAfter(limiteVencimiento))
                .count();

        // Distribución por cuenta ordenada descendente
        List<ReporteCuentaResumen> distribucionCuentas = List.of();
        if (!"SOLICITANTE".equals(rol)) {
            Map<Integer, BigDecimal> valorPorProducto = new HashMap<>();
            for (Lote l : lotesVigentes) {
                valorPorProducto.merge(
                        l.getIdproducto().getId(),
                        l.getCantidadRestante().multiply(l.getCostoUnitario()),
                        BigDecimal::add
                );
            }

            Map<String, List<Producto>> porCuenta = new HashMap<>();
            for (Producto p : activosFiltrados) {
                String clave = resolverCodigoCuenta(p) + "||" + resolverNombreCuenta(p);
                porCuenta.computeIfAbsent(clave, k -> new ArrayList<>()).add(p);
            }

            distribucionCuentas = porCuenta.entrySet().stream().map(e -> {
                        String[] partes = e.getKey().split("\\|\\|", 2);
                        List<Producto> prods = e.getValue();
                        BigDecimal stockSum = prods.stream()
                                .map(Producto::getStockGeneral)
                                .reduce(BigDecimal.ZERO, BigDecimal::add)
                                .setScale(2, RoundingMode.HALF_UP);
                        BigDecimal valSum = prods.stream()
                                .map(p -> valorPorProducto.getOrDefault(p.getId(), BigDecimal.ZERO))
                                .reduce(BigDecimal.ZERO, BigDecimal::add)
                                .setScale(2, RoundingMode.HALF_UP);
                        return new ReporteCuentaResumen(partes[0], partes[1], (long) prods.size(), stockSum, valSum);
                    })
                    .filter(c -> c.valorTotalPeps().compareTo(BigDecimal.ZERO) > 0)
                    .sorted(Comparator.comparing(ReporteCuentaResumen::valorTotalPeps).reversed())
                    .toList();
        }

        // Movimientos Kardex filtrados por rango, turno, cuenta y tipo
        LocalDateTime inicioRango = fechaDesde.atStartOfDay();
        LocalDateTime finRango = fechaHasta.atTime(23, 59, 59);
        List<MovimientoKardex> movs = movimientoKardexRepository.findAllByRangoFecha(inicioRango, finRango).stream()
                .filter(m -> coincideTurno(m.getFecha(), turnoNorm))
                .filter(m -> cuentaFiltro == null || cuentaFiltro.equalsIgnoreCase(resolverCodigoCuenta(m.getProducto())))
                .filter(m -> coincideTipo(m.getTipoMovimiento(), tipoNorm))
                .toList();

        BigDecimal ingresosPeriodo = BigDecimal.ZERO;
        BigDecimal salidasPeriodo = BigDecimal.ZERO;
        for (MovimientoKardex m : movs) {
            if (esEntrada(m.getTipoMovimiento())) {
                ingresosPeriodo = ingresosPeriodo.add(m.getCostoTotal());
            } else {
                salidasPeriodo = salidasPeriodo.add(m.getCostoTotal());
            }
        }

        // Granularidad automática del gráfico: HORA (1 día), DIA (<=31 días) o MES (>31 días)
        long diasRango = ChronoUnit.DAYS.between(fechaDesde, fechaHasta) + 1;
        String granularidad;
        List<DashboardResumen.MesMovimientoResumen> evolucion;

        if (diasRango <= 1) {
            granularidad = "HORA";
            evolucion = agruparPorHora(movs, turnoNorm);
        } else if (diasRango <= 31) {
            granularidad = "DIA";
            evolucion = agruparPorDia(movs, fechaDesde, fechaHasta);
        } else {
            granularidad = "MES";
            evolucion = agruparPorMes(movs, fechaDesde, fechaHasta);
        }

        // PECOSAs filtradas por rol y período
        List<PecosaResponse> pecosas = pecosaService.listar(username);
        long enProcesoTotal = pecosas.stream()
                .filter(p -> "PENDIENTE_FIRMAS".equals(p.estado()) || "APROBADA".equals(p.estado()))
                .count();
        long pendientesAccion = "SOLICITANTE".equals(rol)
                ? enProcesoTotal
                : pecosas.stream().filter(p -> Boolean.TRUE.equals(p.requiereMiFirma()) || Boolean.TRUE.equals(p.puedeDespachar())).count();
        long despachadasPeriodo = pecosas.stream()
                .filter(p -> "DESPACHADA".equals(p.estado()) && p.fechaDespacho() != null)
.filter(p -> !p.fechaDespacho().isBefore(inicioRango) && !p.fechaDespacho().isAfter(finRango))
                .filter(p -> coincideTurno(p.fechaDespacho(), turnoNorm))
                .count();
        return new DashboardResumen(
                rol,
                nombreArea,
                granularidad,
                totalActivos,
                valorizacionTotal,
                ingresosPeriodo.setScale(2, RoundingMode.HALF_UP),
                salidasPeriodo.setScale(2, RoundingMode.HALF_UP),
                stockCritico,
                sinExistencias,
                lotesPorVencer,
                pendientesAccion,
                enProcesoTotal,
                despachadasPeriodo,
                evolucion,
                distribucionCuentas,
                cuentasDisponibles
        );
    }
    private List<DashboardResumen.MesMovimientoResumen> agruparPorHora(List<MovimientoKardex> movs, String turno) {
        int horaIni = "TARDE".equals(turno) ? 13 : ("NOCHE".equals(turno) ? 19 : 7);
        int horaFin = "MANANA".equals(turno) ? 12 : ("TARDE".equals(turno) ? 18 : 22);
        Map<Integer, BigDecimal> ing = new LinkedHashMap<>();
        Map<Integer, BigDecimal> sal = new LinkedHashMap<>();
        for (int h = horaIni; h <= horaFin; h++) {
            ing.put(h, BigDecimal.ZERO);
            sal.put(h, BigDecimal.ZERO);
        }
        for (MovimientoKardex m : movs) {
            int h = m.getFecha().getHour();
            ing.putIfAbsent(h, BigDecimal.ZERO);
            sal.putIfAbsent(h, BigDecimal.ZERO);
            if (esEntrada(m.getTipoMovimiento())) {
                ing.put(h, ing.get(h).add(m.getCostoTotal()));
            } else {
                sal.put(h, sal.get(h).add(m.getCostoTotal()));
            }
        }
        return ing.keySet().stream().sorted().map(h -> new DashboardResumen.MesMovimientoResumen(
                String.format("%02d:00", h),
                ing.get(h).setScale(2, RoundingMode.HALF_UP),
                sal.get(h).setScale(2, RoundingMode.HALF_UP)
        )).toList();
    }
    private List<DashboardResumen.MesMovimientoResumen> agruparPorDia(List<MovimientoKardex> movs, LocalDate desde, LocalDate hasta) {
        Map<LocalDate, BigDecimal> ing = new LinkedHashMap<>();
        Map<LocalDate, BigDecimal> sal = new LinkedHashMap<>();
        for (LocalDate d = desde; !d.isAfter(hasta); d = d.plusDays(1)) {
            ing.put(d, BigDecimal.ZERO);
            sal.put(d, BigDecimal.ZERO);
        }
        for (MovimientoKardex m : movs) {
            LocalDate d = m.getFecha().toLocalDate();
            if (!ing.containsKey(d)) continue;
            if (esEntrada(m.getTipoMovimiento())) {
                ing.put(d, ing.get(d).add(m.getCostoTotal()));
            } else {
                sal.put(d, sal.get(d).add(m.getCostoTotal()));
            }
        }
        DateTimeFormatter fmt = DateTimeFormatter.ofPattern("dd/MM");
        return ing.keySet().stream().map(d -> new DashboardResumen.MesMovimientoResumen(
                d.format(fmt),
                ing.get(d).setScale(2, RoundingMode.HALF_UP),
                sal.get(d).setScale(2, RoundingMode.HALF_UP)
        )).toList();
    }
    private List<DashboardResumen.MesMovimientoResumen> agruparPorMes(List<MovimientoKardex> movs, LocalDate desde, LocalDate hasta) {
        YearMonth ymIni = YearMonth.from(desde);
        YearMonth ymFin = YearMonth.from(hasta);
        Map<YearMonth, BigDecimal> ing = new LinkedHashMap<>();
        Map<YearMonth, BigDecimal> sal = new LinkedHashMap<>();
        for (YearMonth ym = ymIni; !ym.isAfter(ymFin); ym = ym.plusMonths(1)) {
            ing.put(ym, BigDecimal.ZERO);
            sal.put(ym, BigDecimal.ZERO);
        }
        for (MovimientoKardex m : movs) {
            YearMonth ym = YearMonth.from(m.getFecha());
            if (!ing.containsKey(ym)) continue;
            if (esEntrada(m.getTipoMovimiento())) {
                ing.put(ym, ing.get(ym).add(m.getCostoTotal()));
            } else {
                sal.put(ym, sal.get(ym).add(m.getCostoTotal()));
            }
        }
        Locale esPe = Locale.forLanguageTag("es-PE");
        List<DashboardResumen.MesMovimientoResumen> res = new ArrayList<>();
        for (YearMonth ym : ing.keySet()) {
            String mes = ym.getMonth().getDisplayName(TextStyle.SHORT, esPe).replace(".", "");
            String etiqueta = mes.substring(0, 1).toUpperCase() + mes.substring(1) + " " + ym.getYear();
            res.add(new DashboardResumen.MesMovimientoResumen(
                    etiqueta,
                    ing.get(ym).setScale(2, RoundingMode.HALF_UP),
                    sal.get(ym).setScale(2, RoundingMode.HALF_UP)
            ));
        }
        return res;
    }
    private boolean esEntrada(String tipo) {
        return "ENTRADA".equals(tipo) || "AJUSTE_POSITIVO".equals(tipo);
    }
    private boolean coincideTipo(String tipoMovimiento, String filtro) {
        if ("ENTRADAS".equals(filtro)) return esEntrada(tipoMovimiento);
        if ("SALIDAS".equals(filtro)) return !esEntrada(tipoMovimiento);
        return true;
    }
    private boolean coincideTurno(LocalDateTime fecha, String turno) {
        if (fecha == null || "TODOS".equals(turno)) return true;
        int hora = fecha.getHour();
        return switch (turno) {
            case "MANANA" -> hora >= 7 && hora < 13;
            case "TARDE" -> hora >= 13 && hora < 19;
            case "NOCHE" -> hora >= 19 || hora < 7;
            default -> true;
        };
    }
    private String resolverCodigoCuenta(Producto p) {
        if (p.getIdcategoria() != null && p.getIdcategoria().getCodigo() != null) {
            return p.getIdcategoria().getCodigo();
        }
        return (p.getCuenta() != null && !p.getCuenta().isBlank()) ? p.getCuenta() : "SIN-CTA";
    }
    private String resolverNombreCuenta(Producto p) {
        return (p.getIdcategoria() != null && p.getIdcategoria().getNombre() != null)
                ? p.getIdcategoria().getNombre()
                : "Sin cuenta asignada";
    }
}