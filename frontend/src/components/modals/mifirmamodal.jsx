import { useEffect, useRef, useState } from 'react';
import {
    PenTool,
    Upload,
    Trash2,
    X,
    CheckCircle2,
    AlertCircle,
    Eraser,
    Sparkles,
} from 'lucide-react';
import { perfilService } from '../../services/perfilservice';

function procesarImagenFirma(file, quitarFondoBlanco) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('No se pudo leer el archivo seleccionado.'));
        reader.onload = () => {
            const img = new Image();
            img.onerror = () => reject(new Error('El archivo no es una imagen válida.'));
            img.onload = () => {
                const maxW = 420;
                const maxH = 150;
                const escala = Math.min(maxW / img.width, maxH / img.height, 1);
                const w = Math.max(1, Math.round(img.width * escala));
                const h = Math.max(1, Math.round(img.height * escala));

                const canvas = document.createElement('canvas');
                canvas.width = w;
                canvas.height = h;
                const ctx = canvas.getContext('2d');
                ctx.clearRect(0, 0, w, h);
                ctx.drawImage(img, 0, 0, w, h);

                if (quitarFondoBlanco) {
                    const imageData = ctx.getImageData(0, 0, w, h);
                    const data = imageData.data;
                    for (let i = 0; i < data.length; i += 4) {
                        const r = data[i];
                        const g = data[i + 1];
                        const b = data[i + 2];
                        if (r > 205 && g > 205 && b > 205) {
                            data[i + 3] = 0;
                        }
                    }
                    ctx.putImageData(imageData, 0, 0);
                }

                resolve(canvas.toDataURL('image/png'));
            };
            img.src = reader.result;
        };
        reader.readAsDataURL(file);
    });
}

export default function MiFirmaModal({ abierto, onCerrar, onActualizada }) {
    const [modo, setModo] = useState('subir'); // 'subir' | 'dibujar'
    const [perfilFirma, setPerfilFirma] = useState(null);
    const [previewNueva, setPreviewNueva] = useState('');
    const [archivoActual, setArchivoActual] = useState(null);
    const [quitarFondo, setQuitarFondo] = useState(true);
    const [colorTinta, setColorTinta] = useState('#111827');

    const [cargando, setCargando] = useState(false);
    const [guardando, setGuardando] = useState(false);
    const [error, setError] = useState('');
    const [mensaje, setMensaje] = useState('');

    // Canvas de dibujo
    const canvasRef = useRef(null);
    const dibujandoRef = useRef(false);
    const [tieneTrazo, setTieneTrazo] = useState(false);

    useEffect(() => {
        if (!abierto) return;
        setError('');
        setMensaje('');
        setPreviewNueva('');
        setArchivoActual(null);
        setTieneTrazo(false);
        setCargando(true);

        perfilService
            .obtenerMiFirma()
            .then((data) => setPerfilFirma(data))
            .catch((err) => setError(err.response?.data?.message || 'No se pudo cargar tu firma actual.'))
            .finally(() => setCargando(false));
    }, [abierto]);

    useEffect(() => {
        if (!archivoActual) return;
        procesarImagenFirma(archivoActual, quitarFondo)
            .then((dataUrl) => {
                setPreviewNueva(dataUrl);
                setError('');
            })
            .catch((err) => setError(err.message));
    }, [archivoActual, quitarFondo]);

    if (!abierto) return null;

    const obtenerCoords = (e) => {
        const canvas = canvasRef.current;
        const rect = canvas.getBoundingClientRect();
        const scaleX = canvas.width / rect.width;
        const scaleY = canvas.height / rect.height;
        return {
            x: (e.clientX - rect.left) * scaleX,
            y: (e.clientY - rect.top) * scaleY,
        };
    };

    const iniciarTrazo = (e) => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        canvas.setPointerCapture(e.pointerId);
        const ctx = canvas.getContext('2d');
        const { x, y } = obtenerCoords(e);
        ctx.strokeStyle = colorTinta;
        ctx.lineWidth = 2.6;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(x, y);
        dibujandoRef.current = true;
        setTieneTrazo(true);
    };

    const moverTrazo = (e) => {
        if (!dibujandoRef.current) return;
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        const { x, y } = obtenerCoords(e);
        ctx.lineTo(x, y);
        ctx.stroke();
    };

    const terminarTrazo = () => {
        if (!dibujandoRef.current) return;
        dibujandoRef.current = false;
        if (canvasRef.current) {
            setPreviewNueva(canvasRef.current.toDataURL('image/png'));
        }
    };

    const limpiarCanvas = () => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        setTieneTrazo(false);
        setPreviewNueva('');
    };

    const handleSeleccionArchivo = (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        if (!file.type.startsWith('image/')) {
            setError('Selecciona una imagen PNG o JPG.');
            return;
        }
        setArchivoActual(file);
    };

    const guardarFirma = async () => {
        let imagenFinal = previewNueva;
        if (modo === 'dibujar' && canvasRef.current && tieneTrazo) {
            imagenFinal = canvasRef.current.toDataURL('image/png');
        }

        if (!imagenFinal) {
            setError(modo === 'dibujar' ? 'Dibuja tu firma en el recuadro primero.' : 'Selecciona una imagen de tu firma primero.');
            return;
        }

        setGuardando(true);
        setError('');
        try {
            const resp = await perfilService.guardarMiFirma(imagenFinal);
            setPerfilFirma(resp);
            setPreviewNueva('');
            setArchivoActual(null);
            setMensaje('Firma guardada. Se estampará automáticamente en tus próximas PECOSAs.');
            if (onActualizada) onActualizada(resp);
        } catch (err) {
            setError(err.response?.data?.message || 'No se pudo guardar la firma.');
        } finally {
            setGuardando(false);
        }
    };

    const eliminarFirma = async () => {
        setGuardando(true);
        setError('');
        try {
            const resp = await perfilService.eliminarMiFirma();
            setPerfilFirma(resp);
            setMensaje('Firma eliminada de tu perfil.');
            if (onActualizada) onActualizada(resp);
        } catch (err) {
            setError(err.response?.data?.message || 'No se pudo eliminar la firma.');
        } finally {
            setGuardando(false);
        }
    };

    return (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-xl space-y-5 max-h-[92vh] overflow-y-auto">
                <div className="flex items-start justify-between border-b border-slate-200 pb-3">
                    <div>
                        <h3 className="text-2xl font-bold text-[#064c32]">Mi Firma Digital (Imagen)</h3>
                        <p className="text-sm text-slate-600 mt-0.5">
                            {perfilFirma
                                ? `${perfilFirma.nombreCompleto} · ${perfilFirma.nombreArea}`
                                : 'Se imprimirá automáticamente en cada PECOSA que emitas o apruebes.'}
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={onCerrar}
                        className="p-2 rounded-lg hover:bg-slate-100 cursor-pointer"
                    >
                        <X className="w-5 h-5" />
                    </button>
                </div>

                {error && (
                    <div className="flex items-center gap-2.5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm">
                        <AlertCircle className="w-5 h-5 shrink-0" />
                        <span>{error}</span>
                    </div>
                )}

                {mensaje && (
                    <div className="flex items-center gap-2.5 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">
                        <CheckCircle2 className="w-5 h-5 shrink-0" />
                        <span>{mensaje}</span>
                    </div>
                )}

                {/* Firma actual guardada */}
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="flex items-center justify-between mb-2">
                        <span className="text-sm font-bold text-slate-700">Firma registrada actualmente</span>
                        {perfilFirma?.tieneFirma && (
                            <button
                                type="button"
                                disabled={guardando}
                                onClick={eliminarFirma}
                                className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 hover:underline cursor-pointer"
                            >
                                <Trash2 className="w-3.5 h-3.5" /> Quitar firma
                            </button>
                        )}
                    </div>
                    {cargando ? (
                        <p className="text-sm text-slate-500 py-4 text-center">Cargando...</p>
                    ) : perfilFirma?.tieneFirma ? (
                        <div className="bg-white border border-dashed border-slate-300 rounded-xl p-4 flex flex-col items-center">
                            <img
                                src={perfilFirma.firmaImagen}
                                alt="Mi firma actual"
                                className="max-h-24 object-contain"
                            />
                            <span className="text-xs text-slate-500 mt-2 border-t border-slate-300 pt-1 px-8">
                {perfilFirma.nombreCompleto}
              </span>
                        </div>
                    ) : (
                        <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3">
                            Aún no tienes una imagen de firma registrada. Sube una foto de tu firma o dibújala abajo.
                        </p>
                    )}
                </div>

                {/* Selector de modo */}
                <div className="flex gap-2">
                    <button
                        type="button"
                        onClick={() => {
                            setModo('subir');
                            setPreviewNueva('');
                            setError('');
                        }}
                        className={`flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold cursor-pointer ${
                            modo === 'subir'
                                ? 'bg-[#064c32] text-white'
                                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                    >
                        <Upload className="w-4 h-4" /> Subir Imagen (PNG / JPG)
                    </button>
                    <button
                        type="button"
                        onClick={() => {
                            setModo('dibujar');
                            setArchivoActual(null);
                            setPreviewNueva('');
                            setTieneTrazo(false);
                            setError('');
                        }}
                        className={`flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold cursor-pointer ${
                            modo === 'dibujar'
                                ? 'bg-[#064c32] text-white'
                                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                    >
                        <PenTool className="w-4 h-4" /> Dibujar Firma Aquí
                    </button>
                </div>

                {/* MODO SUBIR IMAGEN */}
                {modo === 'subir' && (
                    <div className="space-y-3">
                        <label className="block border-2 border-dashed border-emerald-700/40 hover:border-[#064c32] rounded-xl p-6 text-center cursor-pointer bg-emerald-50/30">
                            <Upload className="w-8 h-8 text-[#064c32] mx-auto mb-2" />
                            <span className="block text-base font-semibold text-slate-800">
                Haz clic para seleccionar la foto o imagen de tu firma
              </span>
                            <span className="block text-xs text-slate-500 mt-1">
                Firma en una hoja blanca con lapicero azul o negro, tómale foto recortada y súbela aquí.
              </span>
                            <input
                                type="file"
                                accept="image/png,image/jpeg,image/webp"
                                onChange={handleSeleccionArchivo}
                                className="hidden"
                            />
                        </label>

                        <label className="flex items-center gap-2.5 text-sm font-medium text-slate-700 cursor-pointer">
                            <input
                                type="checkbox"
                                checked={quitarFondo}
                                onChange={(e) => setQuitarFondo(e.target.checked)}
                                className="w-4 h-4 accent-[#064c32]"
                            />
                            <Sparkles className="w-4 h-4 text-[#064c32]" />
                            Quitar fondo blanco automáticamente (recomendado para fotos en papel)
                        </label>

                        {previewNueva && (
                            <div className="p-4 rounded-xl border border-emerald-200 bg-white text-center">
                                <p className="text-xs font-semibold text-slate-500 mb-2">Vista previa (así saldrá en la PECOSA):</p>
                                <img src={previewNueva} alt="Vista previa firma" className="max-h-28 mx-auto object-contain" />
                            </div>
                        )}
                    </div>
                )}

                {/* MODO DIBUJAR EN CANVAS */}
                {modo === 'dibujar' && (
                    <div className="space-y-3">
                        <div className="flex items-center justify-between text-sm">
                            <div className="flex items-center gap-2">
                                <span className="font-medium text-slate-700">Tinta:</span>
                                <button
                                    type="button"
                                    onClick={() => setColorTinta('#111827')}
                                    className={`w-6 h-6 rounded-full bg-slate-900 cursor-pointer ${
                                        colorTinta === '#111827' ? 'ring-2 ring-offset-2 ring-[#064c32]' : ''
                                    }`}
                                    title="Negro"
                                />
                                <button
                                    type="button"
                                    onClick={() => setColorTinta('#1d4ed8')}
                                    className={`w-6 h-6 rounded-full bg-blue-700 cursor-pointer ${
                                        colorTinta === '#1d4ed8' ? 'ring-2 ring-offset-2 ring-[#064c32]' : ''
                                    }`}
                                    title="Azul lapicero"
                                />
                            </div>
                            <button
                                type="button"
                                onClick={limpiarCanvas}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-100 cursor-pointer"
                            >
                                <Eraser className="w-4 h-4" /> Limpiar recuadro
                            </button>
                        </div>

                        <div className="border-2 border-slate-300 rounded-xl bg-white overflow-hidden">
                            <canvas
                                ref={canvasRef}
                                width={560}
                                height={180}
                                onPointerDown={iniciarTrazo}
                                onPointerMove={moverTrazo}
                                onPointerUp={terminarTrazo}
                                onPointerCancel={terminarTrazo}
                                className="w-full h-44 touch-none cursor-crosshair block"
                            />
                        </div>
                        <p className="text-xs text-slate-500 text-center">
                            Traza tu firma con el mouse, panel táctil o dedo.
                        </p>
                    </div>
                )}

                <div className="flex justify-end gap-3 border-t border-slate-200 pt-4">
                    <button
                        type="button"
                        onClick={onCerrar}
                        className="px-5 py-2.5 rounded-xl border border-slate-300 text-base font-medium cursor-pointer"
                    >
                        Cerrar
                    </button>
                    <button
                        type="button"
                        disabled={guardando}
                        onClick={guardarFirma}
                        className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#064c32] hover:bg-[#053b27] disabled:opacity-60 text-white text-base font-semibold cursor-pointer"
                    >
                        <CheckCircle2 className="w-5 h-5" />
                        {guardando ? 'Guardando...' : 'Guardar Mi Firma'}
                    </button>
                </div>
            </div>
        </div>
    );
}