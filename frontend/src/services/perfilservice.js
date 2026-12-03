import api from './api';

export const perfilService = {
    obtenerMiFirma: async () => {
        const { data } = await api.get('/perfil/firma');
        return data;
    },
    guardarMiFirma: async (firmaImagen) => {
        const { data } = await api.put('/perfil/firma', { firmaImagen });
        return data;
    },
    eliminarMiFirma: async () => {
        const { data } = await api.delete('/perfil/firma');
        return data;
    },
};