// client/src/assets/dynamic-tables.js
// Motor ligero de tablas dinámicas y flexibles para el Sistema de Información AU

(function () {
  'use strict';

  function parseComparableValue(rawText) {
    const cleaned = String(rawText ?? '').trim();
    if (!cleaned) return { type: 'text', value: '' };

    // Formato fecha ISO YYYY-MM-DD
    if (/^\d{4}-\d{2}-\d{2}/.test(cleaned)) {
      const ts = Date.parse(cleaned.slice(0, 10));
      if (!Number.isNaN(ts)) return { type: 'number', value: ts };
    }

    // Números con separadores de miles/porcentajes/unidades (ej: "12.500", "84.5%", "+4.2 °C")
    const numericCandidate = cleaned
      .replace(/\./g, '')
      .replace(/,/g, '.')
      .replace(/[^\d.-]/g, '');

    if (numericCandidate && !Number.isNaN(Number(numericCandidate)) && /\d/.test(cleaned)) {
      return { type: 'number', value: Number(numericCandidate) };
    }

    return { type: 'text', value: cleaned.toLowerCase() };
  }

  function getRealDataRows(tbody) {
    return Array.from(tbody.querySelectorAll('tr')).filter(
      row => !row.classList.contains('au-table-empty-row') && !row.classList.contains('au-table-loading-row')
    );
  }

  function syncEmptyState(table, tbody, visibleCount) {
    const existingEmpty = tbody.querySelector('tr.au-table-empty-row');
    const existingLoading = tbody.querySelector('tr.au-table-loading-row');
    if (existingLoading) return;

    if (visibleCount === 0) {
      if (!existingEmpty) {
        const colCount = Math.max(table.querySelectorAll('thead th').length, 1);
        const tr = document.createElement('tr');
        tr.className = 'au-table-empty-row';
        tr.innerHTML = `<td colspan="${colCount}">Sin registros disponibles para mostrar.</td>`;
        tbody.appendChild(tr);
      }
    } else if (existingEmpty) {
      existingEmpty.remove();
    }
  }

  function syncDataLabels(table, tbody) {
    const headers = Array.from(table.querySelectorAll('thead th')).map(th => th.textContent.trim());
    if (headers.length === 0) return;

    getRealDataRows(tbody).forEach(row => {
      Array.from(row.children).forEach((cell, idx) => {
        if (headers[idx] && !cell.getAttribute('data-label')) {
          cell.setAttribute('data-label', headers[idx]);
        }
      });
    });
  }

  function enhanceTable(table) {
    if (table.dataset.auEnhanced === 'true') return;
    if (table.closest('.oficio-preview') || table.dataset.staticTable === 'true') return;

    const tbody = table.tBodies[0];
    if (!tbody) return;

    table.dataset.auEnhanced = 'true';

    // 1. Asegurar contenedor responsive flexible (.au-table-wrap)
    let wrapper = table.closest('.au-table-wrap');
    if (!wrapper) {
      wrapper = document.createElement('div');
      wrapper.className = 'au-table-wrap';
      table.parentNode.insertBefore(wrapper, table);
      wrapper.appendChild(table);
    }

    // 2. Barra dinámica superior (búsqueda instantánea + contador + densidad)
    const headers = Array.from(table.querySelectorAll('thead th'));
    const showToolbar = headers.length >= 3;
    let searchInput = null;
    let countBadge = null;

    if (showToolbar) {
      const toolbar = document.createElement('div');
      toolbar.className = 'au-table-toolbar';

      searchInput = document.createElement('input');
      searchInput.type = 'search';
      searchInput.className = 'au-table-search';
      searchInput.placeholder = 'Filtrar registros dinámicamente...';
      searchInput.setAttribute('aria-label', 'Filtrar registros de la tabla');

      const meta = document.createElement('div');
      meta.className = 'au-table-meta';

      countBadge = document.createElement('span');
      countBadge.className = 'au-table-count';
      countBadge.textContent = '0 registros';

      const densityBtn = document.createElement('button');
      densityBtn.type = 'button';
      densityBtn.className = 'au-table-density-btn';
      densityBtn.textContent = 'Vista Compacta';
      densityBtn.addEventListener('click', () => {
        const isCompact = wrapper.classList.toggle('au-table-compact');
        densityBtn.textContent = isCompact ? 'Vista Normal' : 'Vista Compacta';
      });

      meta.appendChild(countBadge);
      meta.appendChild(densityBtn);
      toolbar.appendChild(searchInput);
      toolbar.appendChild(meta);

      wrapper.parentNode.insertBefore(toolbar, wrapper);
    }

    let isUpdatingInternally = false;

    const refreshTableView = () => {
      if (isUpdatingInternally) return;
      isUpdatingInternally = true;

      try {
        const term = searchInput ? searchInput.value.trim().toLowerCase() : '';
        const rows = getRealDataRows(tbody);
        let visibleCount = 0;

        rows.forEach(row => {
          const text = row.textContent.toLowerCase();
          const matches = !term || text.includes(term);
          row.style.display = matches ? '' : 'none';
          if (matches) visibleCount += 1;
        });

        syncDataLabels(table, tbody);
        syncEmptyState(table, tbody, visibleCount);

        if (countBadge) {
          countBadge.textContent =
            term && visibleCount !== rows.length
              ? `Mostrando ${visibleCount} de ${rows.length} registros`
              : `${rows.length} ${rows.length === 1 ? 'registro' : 'registros'}`;
        }
      } finally {
        isUpdatingInternally = false;
      }
    };

    if (searchInput) {
      searchInput.addEventListener('input', refreshTableView);
    }

    // 3. Ordenamiento dinámico por columna al hacer clic en los encabezados
    headers.forEach((th, colIndex) => {
      const label = th.textContent.trim().toLowerCase();
      if (!label || label === 'acción' || label === 'acciones') return;

      th.classList.add('au-sortable');
      th.title = 'Clic para ordenar ascendente / descendente';

      th.addEventListener('click', () => {
        const currentDir = th.dataset.sortDir === 'asc' ? 'desc' : 'asc';
        headers.forEach(h => {
          h.classList.remove('au-sort-asc', 'au-sort-desc');
          delete h.dataset.sortDir;
        });

        th.dataset.sortDir = currentDir;
        th.classList.add(currentDir === 'asc' ? 'au-sort-asc' : 'au-sort-desc');

        const rows = getRealDataRows(tbody);
        rows.sort((a, b) => {
          const valA = parseComparableValue(a.children[colIndex]?.textContent);
          const valB = parseComparableValue(b.children[colIndex]?.textContent);

          if (valA.type === 'number' && valB.type === 'number') {
            return currentDir === 'asc' ? valA.value - valB.value : valB.value - valA.value;
          }
          const cmp = String(valA.value).localeCompare(String(valB.value), 'es');
          return currentDir === 'asc' ? cmp : -cmp;
        });

        isUpdatingInternally = true;
        try {
          rows.forEach(row => tbody.appendChild(row));
        } finally {
          isUpdatingInternally = false;
        }
        refreshTableView();
      });
    });

    // 4. Observar cambios dinámicos en el DOM (cargas asíncronas, filtros o inserciones)
    const observer = new MutationObserver(() => {
      refreshTableView();
    });
    observer.observe(tbody, { childList: true });

    table._auRefresh = refreshTableView;
    refreshTableView();
  }

  function initAllTables() {
    document.querySelectorAll('table').forEach(enhanceTable);
  }

  // API pública para cargas dinámicas desde fetch() o scripts de cada vista
  window.AUTableEngine = {
    initAll: initAllTables,
    enhance: enhanceTable,
    refresh(tableOrSelector) {
      const table =
        typeof tableOrSelector === 'string'
          ? document.querySelector(tableOrSelector)
          : tableOrSelector;
      if (table && typeof table._auRefresh === 'function') {
        table._auRefresh();
      }
    },
    setLoading(tableOrSelector, isLoading, mensaje) {
      const table =
        typeof tableOrSelector === 'string'
          ? document.querySelector(tableOrSelector)
          : tableOrSelector;
      const tbody = table?.tBodies?.[0];
      if (!tbody) return;

      const existing = tbody.querySelector('tr.au-table-loading-row');
      if (isLoading) {
        if (!existing) {
          const colCount = Math.max(table.querySelectorAll('thead th').length, 1);
          const tr = document.createElement('tr');
          tr.className = 'au-table-loading-row';
          tr.innerHTML = `<td colspan="${colCount}">${mensaje || 'Cargando datos...'}</td>`;
          tbody.innerHTML = '';
          tbody.appendChild(tr);
        }
      } else if (existing) {
        existing.remove();
        if (typeof table._auRefresh === 'function') table._auRefresh();
      }
    },
    renderRows(tableOrSelector, rows, columns) {
      const table =
        typeof tableOrSelector === 'string'
          ? document.querySelector(tableOrSelector)
          : tableOrSelector;
      const tbody = table?.tBodies?.[0];
      if (!tbody) return;

      tbody.innerHTML = '';
      if (Array.isArray(rows) && rows.length > 0) {
        const fragment = document.createDocumentFragment();
        rows.forEach(item => {
          const tr = document.createElement('tr');
          columns.forEach(col => {
            const td = document.createElement('td');
            if (typeof col.render === 'function') {
              td.innerHTML = col.render(item);
            } else {
              td.textContent = item[col.key] ?? '';
            }
            tr.appendChild(td);
          });
          fragment.appendChild(tr);
        });
        tbody.appendChild(fragment);
      }

      if (typeof table._auRefresh === 'function') {
        table._auRefresh();
      }
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initAllTables);
  } else {
    initAllTables();
  }
})();
