import api from './api';

export const trazabilidadService = {
    obtenerPorProducto: async (idProducto) => {
        const { data } = await api.get(`/trazabilidad/producto/${idProducto}`);
        return data;
    },
    obtenerPorCodigo: async (codigo) => {
        const { data } = await api.get(`/trazabilidad/codigo/${encodeURIComponent(codigo)}`);
        return data;
    },
};