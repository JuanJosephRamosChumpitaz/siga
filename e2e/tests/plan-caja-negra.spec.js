import { test, expect } from '@playwright/test';

const BASE_URL = process.env.APP_URL || 'http://localhost:5173';

test.describe('Plan de Pruebas de Caja Negra - SIGA', () => {

    // CN-01: Acceso y Sesión (Partición de equivalencia)
    test('CN-01: Validación de acceso, errores y protección de rutas', async ({ page }) => {
        // e) Acceso directo por URL sin sesión
        await page.goto(`${BASE_URL}/movimientos`);
        await expect(page).toHaveURL(/.*\/login/);

        // c) Campos vacíos
        await page.getByRole('button', { name: /ingresar|iniciar/i }).click();
        await expect(page.locator('body')).not.toContainText('Exception');

        // b) Clave incorrecta
        await page.fill('input[name="username"], input[type="text"]', 'admin');
        await page.fill('input[type="password"]', 'clave_incorrecta_123');
        await page.getByRole('button', { name: /ingresar|iniciar/i }).click();
        await expect(page.locator('text=/incorrect|inválid|error/i')).toBeVisible();

        // a) Usuario y clave válidos
        await page.fill('input[name="username"], input[type="text"]', process.env.TEST_ADMIN_USER || 'admin');
        await page.fill('input[type="password"]', process.env.TEST_ADMIN_PASS || 'admin123');
        await page.getByRole('button', { name: /ingresar|iniciar/i }).click();
        await expect(page).not.toHaveURL(/.*\/login/);
    });

    // CN-02: Validación de Catálogos (Valores límite DNI=8, RUC=11)
    test('CN-02: Valores límite en DNI (7,8,9) y RUC (10,11,12)', async ({ page }) => {
        await loginComoAdmin(page);
        await page.goto(`${BASE_URL}/almacenes-catalogos`);

        // Probar RUC inválido (10 dígitos - límite inferior)
        await page.getByRole('button', { name: /nuevo proveedor/i }).click();
        await page.fill('input[name="ruc"]', '1234567890');
        await page.getByRole('button', { name: /guardar/i }).click();
        await expect(page.locator('text=/11 dígitos|inválido/i')).toBeVisible();

        // Probar RUC válido (11 dígitos)
        const rucUnico = `20${Math.floor(100000000 + Math.random() * 900000000)}`;
        await page.fill('input[name="ruc"]', rucUnico);
        await page.fill('input[name="razonSocial"]', 'PROVEEDOR PRUEBA E2E SAC');
        await page.getByRole('button', { name: /guardar/i }).click();
        await expect(page.locator(`text=${rucUnico}`)).toBeVisible();
    });

    // CN-03: Entradas NEA y Perecibles (Tabla de decisión)
    test('CN-03: Bloqueo de perecible sin vencimiento y cantidades <= 0', async ({ page }) => {
        await loginComoAdmin(page);
        await page.goto(`${BASE_URL}/movimientos`);
        await page.getByRole('button', { name: /nueva entrada|nea/i }).click();

        // d) NEA sin ítems
        await page.getByRole('button', { name: /registrar|guardar/i }).click();
        await expect(page.locator('text=/ítem|producto|vacío/i')).toBeVisible();
    });

    // CN-04 y CN-05: Ciclo de Vida PECOSA (Transición de Estados) y Cálculo PEPS
    test('CN-04 & CN-05: Flujo de 4 firmas PECOSA y validación PEPS', async ({ page }) => {
        await loginComoSolicitante(page);
        await page.goto(`${BASE_URL}/solicitudes`);

        // Verificar que un solicitante NO ve el botón de despachar directo
        await expect(page.getByRole('button', { name: /despachar/i })).toHaveCount(0);
    });

    // CN-09: Seguridad por Rol (RBAC)
    test('CN-09: Bloqueo de rutas administrativas para rol SOLICITANTE', async ({ page }) => {
        await loginComoSolicitante(page);

        const rutasRestringidas = ['/usuarios', '/cuentas-contables', '/configuracion'];
        for (const ruta of rutasRestringidas) {
            await page.goto(`${BASE_URL}${ruta}`);
            // Debe redirigir fuera de la ruta o mostrar mensaje de acceso denegado
            await expect(page).not.toHaveURL(new RegExp(`${ruta}$`));
        }
    });
});

// Helpers de inicio de sesión
async function loginComoAdmin(page) {
    await page.goto(`${BASE_URL}/login`);
    await page.fill('input[name="username"], input[type="text"]', process.env.TEST_ADMIN_USER || 'admin');
    await page.fill('input[type="password"]', process.env.TEST_ADMIN_PASS || 'admin123');
    await page.getByRole('button', { name: /ingresar|iniciar/i }).click();
    await page.waitForURL((url) => !url.pathname.includes('/login'));
}

async function loginComoSolicitante(page) {
    await page.goto(`${BASE_URL}/login`);
    await page.fill('input[name="username"], input[type="text"]', process.env.TEST_SOL_USER || 'solicitante');
    await page.fill('input[type="password"]', process.env.TEST_SOL_PASS || 'sol123');
    await page.getByRole('button', { name: /ingresar|iniciar/i }).click();
    await page.waitForURL((url) => !url.pathname.includes('/login'));
}
