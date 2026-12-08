// client/src/assets/geografia-loader.js
// Carga dinámica en cascada (Estado -> Municipio -> Parroquia -> Ciudad)
// Consulta GET /api/geografia/catalogo (MySQL) y usa respaldo local sincronizado con 01_geografia_venezuela.sql

(function () {
  'use strict';

  const FALLBACK_CATALOGO = {
    estados: [
      { id_subregion: 1,  nombre: 'Amazonas' },
      { id_subregion: 2,  nombre: 'Anzoátegui' },
      { id_subregion: 3,  nombre: 'Apure' },
      { id_subregion: 4,  nombre: 'Aragua' },
      { id_subregion: 5,  nombre: 'Barinas' },
      { id_subregion: 6,  nombre: 'Bolívar' },
      { id_subregion: 7,  nombre: 'Carabobo' },
      { id_subregion: 8,  nombre: 'Cojedes' },
      { id_subregion: 9,  nombre: 'Delta Amacuro' },
      { id_subregion: 10, nombre: 'Distrito Capital' },
      { id_subregion: 11, nombre: 'Falcón' },
      { id_subregion: 12, nombre: 'Guárico' },
      { id_subregion: 13, nombre: 'Lara' },
      { id_subregion: 14, nombre: 'Mérida' },
      { id_subregion: 15, nombre: 'Miranda' },
      { id_subregion: 16, nombre: 'Monagas' },
      { id_subregion: 17, nombre: 'Nueva Esparta' },
      { id_subregion: 18, nombre: 'Portuguesa' },
      { id_subregion: 19, nombre: 'Sucre' },
      { id_subregion: 20, nombre: 'Táchira' },
      { id_subregion: 21, nombre: 'Trujillo' },
      { id_subregion: 22, nombre: 'La Guaira' },
      { id_subregion: 23, nombre: 'Yaracuy' },
      { id_subregion: 24, nombre: 'Zulia' }
    ],
    municipios: [
      { id_municipio: 101, id_subregion: 1,  nombre: 'Atures' },
      { id_municipio: 102, id_subregion: 1,  nombre: 'Atabapo' },
      { id_municipio: 201, id_subregion: 2,  nombre: 'Simón Bolívar' },
      { id_municipio: 202, id_subregion: 2,  nombre: 'Sotillo' },
      { id_municipio: 203, id_subregion: 2,  nombre: 'Simón Rodríguez' },
      { id_municipio: 301, id_subregion: 3,  nombre: 'San Fernando' },
      { id_municipio: 302, id_subregion: 3,  nombre: 'Páez' },
      { id_municipio: 401, id_subregion: 4,  nombre: 'Girardot' },
      { id_municipio: 402, id_subregion: 4,  nombre: 'Santiago Mariño' },
      { id_municipio: 403, id_subregion: 4,  nombre: 'José Félix Ribas' },
      { id_municipio: 501, id_subregion: 5,  nombre: 'Barinas' },
      { id_municipio: 502, id_subregion: 5,  nombre: 'Pedraza' },
      { id_municipio: 601, id_subregion: 6,  nombre: 'Angostura del Orinoco' },
      { id_municipio: 602, id_subregion: 6,  nombre: 'Caroní' },
      { id_municipio: 701, id_subregion: 7,  nombre: 'Valencia' },
      { id_municipio: 702, id_subregion: 7,  nombre: 'Naguanagua' },
      { id_municipio: 703, id_subregion: 7,  nombre: 'Puerto Cabello' },
      { id_municipio: 801, id_subregion: 8,  nombre: 'Ezequiel Zamora' },
      { id_municipio: 802, id_subregion: 8,  nombre: 'Tinaquillo' },
      { id_municipio: 901, id_subregion: 9,  nombre: 'Tucupita' },
      { id_municipio: 902, id_subregion: 9,  nombre: 'Casacoima' },
      { id_municipio: 1001, id_subregion: 10, nombre: 'Libertador' },
      { id_municipio: 1101, id_subregion: 11, nombre: 'Miranda' },
      { id_municipio: 1102, id_subregion: 11, nombre: 'Carirubana' },
      { id_municipio: 1201, id_subregion: 12, nombre: 'Juan Germán Roscio' },
      { id_municipio: 1202, id_subregion: 12, nombre: 'Francisco de Miranda' },
      { id_municipio: 1203, id_subregion: 12, nombre: 'Leonardo Infante' },
      { id_municipio: 1204, id_subregion: 12, nombre: 'José Tadeo Monagas' },
      { id_municipio: 1301, id_subregion: 13, nombre: 'Iribarren' },
      { id_municipio: 1302, id_subregion: 13, nombre: 'Palavecino' },
      { id_municipio: 1401, id_subregion: 14, nombre: 'Libertador' },
      { id_municipio: 1402, id_subregion: 14, nombre: 'Alberto Adriani' },
      { id_municipio: 1501, id_subregion: 15, nombre: 'Guaicaipuro' },
      { id_municipio: 1502, id_subregion: 15, nombre: 'Sucre' },
      { id_municipio: 1503, id_subregion: 15, nombre: 'Chacao' },
      { id_municipio: 1504, id_subregion: 15, nombre: 'Plaza' },
      { id_municipio: 1601, id_subregion: 16, nombre: 'Maturín' },
      { id_municipio: 1602, id_subregion: 16, nombre: 'Caripe' },
      { id_municipio: 1701, id_subregion: 17, nombre: 'Arismendi' },
      { id_municipio: 1702, id_subregion: 17, nombre: 'Mariño' },
      { id_municipio: 1801, id_subregion: 18, nombre: 'Guanare' },
      { id_municipio: 1802, id_subregion: 18, nombre: 'Páez' },
      { id_municipio: 1901, id_subregion: 19, nombre: 'Sucre' },
      { id_municipio: 1902, id_subregion: 19, nombre: 'Bermúdez' },
      { id_municipio: 2001, id_subregion: 20, nombre: 'San Cristóbal' },
      { id_municipio: 2002, id_subregion: 20, nombre: 'Cárdenas' },
      { id_municipio: 2101, id_subregion: 21, nombre: 'Trujillo' },
      { id_municipio: 2102, id_subregion: 21, nombre: 'Valera' },
      { id_municipio: 2201, id_subregion: 22, nombre: 'Vargas' },
      { id_municipio: 2301, id_subregion: 23, nombre: 'San Felipe' },
      { id_municipio: 2302, id_subregion: 23, nombre: 'Peña' },
      { id_municipio: 2401, id_subregion: 24, nombre: 'Maracaibo' },
      { id_municipio: 2402, id_subregion: 24, nombre: 'San Francisco' },
      { id_municipio: 2403, id_subregion: 24, nombre: 'Cabimas' }
    ],
    parroquias: [
      { id_parroquia: 10101, id_municipio: 101, nombre: 'Fernando Girón Tovar', ciudad: 'Puerto Ayacucho' },
      { id_parroquia: 10102, id_municipio: 101, nombre: 'Luis Alberto Gómez', ciudad: 'Puerto Ayacucho' },
      { id_parroquia: 10201, id_municipio: 102, nombre: 'San Fernando de Atabapo', ciudad: 'San Fernando de Atabapo' },
      { id_parroquia: 20101, id_municipio: 201, nombre: 'El Carmen', ciudad: 'Barcelona' },
      { id_parroquia: 20102, id_municipio: 201, nombre: 'San Cristóbal', ciudad: 'Barcelona' },
      { id_parroquia: 20201, id_municipio: 202, nombre: 'Puerto La Cruz', ciudad: 'Puerto La Cruz' },
      { id_parroquia: 20301, id_municipio: 203, nombre: 'Edmundo Barrios', ciudad: 'El Tigre' },
      { id_parroquia: 30101, id_municipio: 301, nombre: 'San Fernando', ciudad: 'San Fernando de Apure' },
      { id_parroquia: 30102, id_municipio: 301, nombre: 'El Recreo', ciudad: 'San Fernando de Apure' },
      { id_parroquia: 30201, id_municipio: 302, nombre: 'Guasdualito', ciudad: 'Guasdualito' },
      { id_parroquia: 40101, id_municipio: 401, nombre: 'Madre María de San José', ciudad: 'Maracay' },
      { id_parroquia: 40102, id_municipio: 401, nombre: 'Las Delicias', ciudad: 'Maracay' },
      { id_parroquia: 40201, id_municipio: 402, nombre: 'Turmero', ciudad: 'Turmero' },
      { id_parroquia: 40301, id_municipio: 403, nombre: 'Juan Vicente Bolívar y Ponte', ciudad: 'La Victoria' },
      { id_parroquia: 50101, id_municipio: 501, nombre: 'Barinas', ciudad: 'Barinas' },
      { id_parroquia: 50102, id_municipio: 501, nombre: 'Corazón de Jesús', ciudad: 'Barinas' },
      { id_parroquia: 50201, id_municipio: 502, nombre: 'Ciudad Bolivia', ciudad: 'Ciudad Bolivia' },
      { id_parroquia: 60101, id_municipio: 601, nombre: 'Catedral', ciudad: 'Ciudad Bolívar' },
      { id_parroquia: 60102, id_municipio: 601, nombre: 'Vista Hermosa', ciudad: 'Ciudad Bolívar' },
      { id_parroquia: 60201, id_municipio: 602, nombre: 'Unare', ciudad: 'Puerto Ordaz' },
      { id_parroquia: 60202, id_municipio: 602, nombre: 'Cachamay', ciudad: 'Puerto Ordaz' },
      { id_parroquia: 70101, id_municipio: 701, nombre: 'San José', ciudad: 'Valencia' },
      { id_parroquia: 70102, id_municipio: 701, nombre: 'Santa Rosa', ciudad: 'Valencia' },
      { id_parroquia: 70103, id_municipio: 701, nombre: 'Miguel Peña', ciudad: 'Valencia' },
      { id_parroquia: 70201, id_municipio: 702, nombre: 'Naguanagua', ciudad: 'Naguanagua' },
      { id_parroquia: 70301, id_municipio: 703, nombre: 'Unión', ciudad: 'Puerto Cabello' },
      { id_parroquia: 80101, id_municipio: 801, nombre: 'San Carlos de Austria', ciudad: 'San Carlos' },
      { id_parroquia: 80201, id_municipio: 802, nombre: 'Tinaquillo', ciudad: 'Tinaquillo' },
      { id_parroquia: 90101, id_municipio: 901, nombre: 'San José', ciudad: 'Tucupita' },
      { id_parroquia: 90201, id_municipio: 902, nombre: 'Sierra Imataca', ciudad: 'Sierra Imataca' },
      { id_parroquia: 100101, id_municipio: 1001, nombre: 'El Valle', ciudad: 'Caracas' },
      { id_parroquia: 100102, id_municipio: 1001, nombre: 'El Recreo', ciudad: 'Caracas' },
      { id_parroquia: 100103, id_municipio: 1001, nombre: 'Catedral', ciudad: 'Caracas' },
      { id_parroquia: 100104, id_municipio: 1001, nombre: 'Sucre (Catia)', ciudad: 'Caracas' },
      { id_parroquia: 100105, id_municipio: 1001, nombre: 'La Candelaria', ciudad: 'Caracas' },
      { id_parroquia: 110101, id_municipio: 1101, nombre: 'San Antonio', ciudad: 'Coro' },
      { id_parroquia: 110102, id_municipio: 1101, nombre: 'Santa Ana', ciudad: 'Coro' },
      { id_parroquia: 110201, id_municipio: 1102, nombre: 'Norte', ciudad: 'Punto Fijo' },
      { id_parroquia: 120101, id_municipio: 1201, nombre: 'San Juan de los Morros', ciudad: 'San Juan de los Morros' },
      { id_parroquia: 120102, id_municipio: 1201, nombre: 'Cantagallo', ciudad: 'San Juan de los Morros' },
      { id_parroquia: 120103, id_municipio: 1201, nombre: 'Parapara', ciudad: 'Parapara' },
      { id_parroquia: 120201, id_municipio: 1202, nombre: 'Calabozo', ciudad: 'Calabozo' },
      { id_parroquia: 120202, id_municipio: 1202, nombre: 'El Rastro', ciudad: 'Calabozo' },
      { id_parroquia: 120301, id_municipio: 1203, nombre: 'Valle de la Pascua', ciudad: 'Valle de la Pascua' },
      { id_parroquia: 120401, id_municipio: 1204, nombre: 'Altagracia de Orituco', ciudad: 'Altagracia de Orituco' },
      { id_parroquia: 130101, id_municipio: 1301, nombre: 'Concepción', ciudad: 'Barquisimeto' },
      { id_parroquia: 130102, id_municipio: 1301, nombre: 'Catedral', ciudad: 'Barquisimeto' },
      { id_parroquia: 130201, id_municipio: 1302, nombre: 'Cabudare', ciudad: 'Cabudare' },
      { id_parroquia: 140101, id_municipio: 1401, nombre: 'El Llano', ciudad: 'Mérida' },
      { id_parroquia: 140102, id_municipio: 1401, nombre: 'Milla', ciudad: 'Mérida' },
      { id_parroquia: 140201, id_municipio: 1402, nombre: 'Presidente Betancourt', ciudad: 'El Vigía' },
      { id_parroquia: 150101, id_municipio: 1501, nombre: 'Los Teques', ciudad: 'Los Teques' },
      { id_parroquia: 150102, id_municipio: 1501, nombre: 'San Pedro', ciudad: 'Los Teques' },
      { id_parroquia: 150201, id_municipio: 1502, nombre: 'Petare', ciudad: 'Caracas' },
      { id_parroquia: 150202, id_municipio: 1502, nombre: 'Leoncio Martínez', ciudad: 'Caracas' },
      { id_parroquia: 150301, id_municipio: 1503, nombre: 'Chacao', ciudad: 'Caracas' },
      { id_parroquia: 150401, id_municipio: 1504, nombre: 'Guarenas', ciudad: 'Guarenas' },
      { id_parroquia: 160101, id_municipio: 1601, nombre: 'Alto de los Godos', ciudad: 'Maturín' },
      { id_parroquia: 160102, id_municipio: 1601, nombre: 'San Simón', ciudad: 'Maturín' },
      { id_parroquia: 160201, id_municipio: 1602, nombre: 'Caripe', ciudad: 'Caripe' },
      { id_parroquia: 170101, id_municipio: 1701, nombre: 'La Asunción', ciudad: 'La Asunción' },
      { id_parroquia: 170201, id_municipio: 1702, nombre: 'Porlamar', ciudad: 'Porlamar' },
      { id_parroquia: 180101, id_municipio: 1801, nombre: 'Guanare', ciudad: 'Guanare' },
      { id_parroquia: 180201, id_municipio: 1802, nombre: 'Acarigua', ciudad: 'Acarigua' },
      { id_parroquia: 190101, id_municipio: 1901, nombre: 'Altagracia', ciudad: 'Cumaná' },
      { id_parroquia: 190102, id_municipio: 1901, nombre: 'Valentín Valiente', ciudad: 'Cumaná' },
      { id_parroquia: 190201, id_municipio: 1902, nombre: 'Santa Catalina', ciudad: 'Carúpano' },
      { id_parroquia: 200101, id_municipio: 2001, nombre: 'San Juan Bautista', ciudad: 'San Cristóbal' },
      { id_parroquia: 200102, id_municipio: 2001, nombre: 'Pedro María Morantes', ciudad: 'San Cristóbal' },
      { id_parroquia: 200201, id_municipio: 2002, nombre: 'Táriba', ciudad: 'Táriba' },
      { id_parroquia: 210101, id_municipio: 2101, nombre: 'Cristóbal Mendoza', ciudad: 'Trujillo' },
      { id_parroquia: 210201, id_municipio: 2102, nombre: 'Juan Ignacio Montilla', ciudad: 'Valera' },
      { id_parroquia: 220101, id_municipio: 2201, nombre: 'La Guaira', ciudad: 'La Guaira' },
      { id_parroquia: 220102, id_municipio: 2201, nombre: 'Maiquetía', ciudad: 'Maiquetía' },
      { id_parroquia: 220103, id_municipio: 2201, nombre: 'Catia La Mar', ciudad: 'Catia La Mar' },
      { id_parroquia: 230101, id_municipio: 2301, nombre: 'San Felipe', ciudad: 'San Felipe' },
      { id_parroquia: 230201, id_municipio: 2302, nombre: 'Yaritagua', ciudad: 'Yaritagua' },
      { id_parroquia: 240101, id_municipio: 2401, nombre: 'Chiquinquirá', ciudad: 'Maracaibo' },
      { id_parroquia: 240102, id_municipio: 2401, nombre: 'Coquivacoa', ciudad: 'Maracaibo' },
      { id_parroquia: 240201, id_municipio: 2402, nombre: 'San Francisco', ciudad: 'San Francisco' },
      { id_parroquia: 240301, id_municipio: 2403, nombre: 'Carmen Herrera', ciudad: 'Cabimas' }
    ]
  };

  async function obtenerCatalogoGeografico() {
    const apiBase = window.location.protocol.startsWith('http')
      ? window.location.origin
      : 'http://localhost:3000';

    try {
      const resp = await fetch(`${apiBase}/api/geografia/catalogo`, {
        headers: { Accept: 'application/json' }
      });
      if (resp.ok) {
        const json = await resp.json();
        if (json?.ok && Array.isArray(json.datos?.estados) && json.datos.estados.length > 0) {
          return json.datos;
        }
      }
    } catch {
      // Uso transparente del respaldo sincronizado si el servidor HTTP no está activo
    }
    return FALLBACK_CATALOGO;
  }

  function poblarSelect(selectEl, items, getValue, getLabel, placeholder) {
    if (!selectEl) return;
    selectEl.innerHTML = '';

    if (placeholder) {
      const optPlaceholder = document.createElement('option');
      optPlaceholder.value = '';
      optPlaceholder.textContent = placeholder;
      optPlaceholder.disabled = true;
      selectEl.appendChild(optPlaceholder);
    }

    items.forEach(item => {
      const option = document.createElement('option');
      option.value = String(getValue(item));
      option.textContent = String(getLabel(item));
      selectEl.appendChild(option);
    });

    if (items.length > 0) {
      selectEl.selectedIndex = placeholder ? 1 : 0;
    }
  }

  async function inicializarSelectoresGeograficos() {
    const estadoSel = document.getElementById('estado');
    const municipioSel = document.getElementById('municipio');
    const parroquiaSel = document.getElementById('parroquia');
    const ciudadSel = document.getElementById('ciudad');

    if (!estadoSel || !municipioSel || !parroquiaSel) return;

    const catalogo = await obtenerCatalogoGeografico();
    const estadosOrdenados = [...catalogo.estados].sort((a, b) =>
      a.nombre.localeCompare(b.nombre, 'es')
    );

    const actualizarCiudades = (parroquiasFiltradas, idParroquiaSeleccionada) => {
      if (!ciudadSel) return;
      const parroquiaActual = parroquiasFiltradas.find(
        p => String(p.id_parroquia) === String(idParroquiaSeleccionada)
      );
      const ciudadesUnicas = Array.from(
        new Set(
          parroquiasFiltradas
            .map(p => p.ciudad || p.nombre)
            .filter(Boolean)
        )
      );
      poblarSelect(ciudadSel, ciudadesUnicas, c => c, c => c);
      if (parroquiaActual?.ciudad) {
        ciudadSel.value = parroquiaActual.ciudad;
      }
    };

    const actualizarParroquias = idMunicipio => {
      const parroquiasFiltradas = catalogo.parroquias
        .filter(p => String(p.id_municipio) === String(idMunicipio))
        .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));

      poblarSelect(parroquiaSel, parroquiasFiltradas, p => p.id_parroquia, p => p.nombre);
      actualizarCiudades(parroquiasFiltradas, parroquiaSel.value);
    };

    const actualizarMunicipios = idSubregion => {
      const municipiosFiltrados = catalogo.municipios
        .filter(m => String(m.id_subregion) === String(idSubregion))
        .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));

      poblarSelect(municipioSel, municipiosFiltrados, m => m.id_municipio, m => m.nombre);
      actualizarParroquias(municipioSel.value);
    };

    poblarSelect(estadoSel, estadosOrdenados, e => e.id_subregion, e => e.nombre);

    // Preseleccionar Guárico si existe (coherente con el contexto subregional) o el primero
    const guarico = estadosOrdenados.find(e => e.nombre.toLowerCase().includes('guárico'));
    if (guarico) {
      estadoSel.value = String(guarico.id_subregion);
    }
    actualizarMunicipios(estadoSel.value);

    estadoSel.addEventListener('change', () => actualizarMunicipios(estadoSel.value));
    municipioSel.addEventListener('change', () => actualizarParroquias(municipioSel.value));
    parroquiaSel.addEventListener('change', () => {
      const parroquiasFiltradas = catalogo.parroquias.filter(
        p => String(p.id_municipio) === String(municipioSel.value)
      );
      actualizarCiudades(parroquiasFiltradas, parroquiaSel.value);
    });

    const form = estadoSel.closest('form');
    if (form) {
      form.addEventListener('reset', () => {
        setTimeout(() => actualizarMunicipios(estadoSel.value), 0);
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', inicializarSelectoresGeograficos);
  } else {
    inicializarSelectoresGeograficos();
  }
})();
