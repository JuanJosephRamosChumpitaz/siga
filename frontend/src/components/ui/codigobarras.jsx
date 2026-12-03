import { useEffect, useRef } from 'react';
import JsBarcode from 'jsbarcode';

export default function CodigoBarras({
                                         valor,
                                         height = 54,
                                         width = 1.8,
                                         fontSize = 13,
                                         displayValue = true,
                                     }) {
    const svgRef = useRef(null);

    useEffect(() => {
        if (!svgRef.current || !valor) return;
        try {
            JsBarcode(svgRef.current, String(valor).trim(), {
                format: 'CODE128',
                lineColor: '#111111',
                background: '#ffffff',
                width,
                height,
                displayValue,
                fontSize,
                margin: 6,
                fontOptions: 'bold',
            });
        } catch {
            // Ignora caracteres no soportados mientras se edita
        }
    }, [valor, height, width, fontSize, displayValue]);

    if (!valor) return null;
    return <svg ref={svgRef} className="max-w-full h-auto mx-auto" />;
}