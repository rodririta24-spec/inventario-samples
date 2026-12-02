import { CATEGORIES, STATUSES, DUE_STATES, labelOf } from '../lib/constants.js';
import { dueState, formatDate } from '../lib/dates.js';
import { esc } from '../lib/html.js';
import { optionsHTML } from './form.js';

const CARDS = [
  ['en_poder', 'En mi poder'],
  ['por_vencer', 'Por vencer'],
  ['vencido', 'Vencidos'],
  ['asignados', 'Asignados a otros'],
];

const COLS = [
  ['product', 'Producto'], ['category', 'Categoría'], ['model', 'Modelo'], ['color', 'Color'],
  ['serial', 'Serial / IMEI'], ['status', 'Estado'], ['owner', 'Owner'], ['location', 'Locación'], ['dueDate', 'Vencimiento'],
];

export function renderSummary(el, summary, active, onPick) {
  el.innerHTML = CARDS.map(([k, label]) => `
    <button class="stat stat-${k}${active === k ? ' active' : ''}" data-quick="${k}">
      <span class="stat-value">${summary[k]}</span><span class="stat-label">${label}</span>
    </button>`).join('');
  el.querySelectorAll('[data-quick]').forEach((b) => (b.onclick = () => onPick(b.dataset.quick === active ? '' : b.dataset.quick)));
}

// Recuadro destacado con los equipos de un estado (independiente de los filtros de la tabla).
// ctx: { today, isAdmin, selected }; opts: { title, actionLabel };
// handlers: { onOpen(id), onSelect(id, on), onSelectAll(on), onAction() }
export function renderHighlight(el, devices, ctx, opts, handlers) {
  const { today, isAdmin, selected } = ctx;
  el.hidden = devices.length === 0;
  if (!devices.length) {
    el.innerHTML = '';
    return;
  }
  const count = devices.filter((d) => selected.has(d.id)).length;
  const allSelected = count === devices.length;
  const meta = (label, value) => (value ? `<span><span class="muted">${label}</span> ${esc(value)}</span>` : '');
  el.innerHTML = `
    <div class="pending-top">
      <h2 class="pending-title">${esc(opts.title)} <span class="pending-count">${devices.length}</span></h2>
      ${isAdmin ? `<div class="pending-actions">
        <label class="check"><input type="checkbox" class="pending-all" ${allSelected ? 'checked' : ''}> Seleccionar todos</label>
        <button type="button" class="btn btn-primary pending-action" ${count ? '' : 'disabled'}>
          ${esc(opts.actionLabel)}${count ? ` (${count})` : ''}
        </button>
      </div>` : ''}
    </div>
    <div class="pending-grid">
      ${devices.map((d) => {
        const ds = dueState(d, today);
        const on = selected.has(d.id);
        return `<div class="pending-item${on ? ' selected' : ''}" data-id="${esc(d.id)}" tabindex="0" role="button" aria-label="Abrir ${esc(d.product)}">
          <span class="pending-head">
            ${isAdmin ? `<input type="checkbox" class="pending-check" data-sel="${esc(d.id)}" ${on ? 'checked' : ''} aria-label="Seleccionar ${esc(d.product)}">` : ''}
            <span class="strong">${esc(d.product)}</span>
            ${d.dueDate ? `<span class="due due-${ds ?? 'none'}" title="${esc(DUE_STATES[ds] ?? '')}">${esc(formatDate(d.dueDate))}</span>` : ''}
          </span>
          <span class="pending-meta">
            ${meta('Modelo', d.model)}${meta('Color', d.color)}
          </span>
          ${d.serial ? `<span class="mono">${esc(d.serial)}</span>` : ''}
          <span class="pending-meta">
            ${meta('Owner', d.owner)}${meta('Locación', d.location)}
          </span>
        </div>`;
      }).join('')}
    </div>`;
  el.querySelectorAll('.pending-item').forEach((item) => {
    item.onclick = (e) => {
      if (e.target.closest('.pending-check')) return;
      handlers.onOpen(item.dataset.id);
    };
    item.onkeydown = (e) => {
      if (e.target === item && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        handlers.onOpen(item.dataset.id);
      }
    };
  });
  el.querySelectorAll('.pending-check').forEach((cb) => (cb.onchange = () => handlers.onSelect(cb.dataset.sel, cb.checked)));
  el.querySelector('.pending-all')?.addEventListener('change', (e) => handlers.onSelectAll(e.target.checked));
  el.querySelector('.pending-action')?.addEventListener('click', handlers.onAction);
}

export function renderToolbar(el, onChange) {
  const dueOptions = Object.entries(DUE_STATES).map(([value, label]) => ({ value, label }));
  el.innerHTML = `
    <input type="search" id="f-q" placeholder="Buscar producto, modelo, serial/IMEI u owner…" aria-label="Buscar">
    <select id="f-category" aria-label="Categoría"><option value="">Todas las categorías</option>${optionsHTML(CATEGORIES)}</select>
    <div class="status-filter-wrap" id="f-status-wrap">
      <button type="button" class="btn" id="f-status-btn" aria-haspopup="true" aria-expanded="false">Estado</button>
      <div class="status-dropdown" id="f-status-dropdown" hidden role="listbox" aria-multiselectable="true">
        ${STATUSES.map((s) => `
          <label class="check status-opt" data-value="${esc(s.value)}">
            <input type="checkbox" value="${esc(s.value)}">${esc(s.label)}
          </label>`).join('')}
      </div>
    </div>
    <select id="f-owner" aria-label="Owner"></select>
    <select id="f-location" aria-label="Locación"></select>
    <select id="f-due" aria-label="Vencimiento"><option value="">Cualquier vencimiento</option>${optionsHTML(dueOptions)}</select>
    <label class="check"><input type="checkbox" id="f-returned"> Mostrar devueltos</label>
    <button class="btn btn-ghost" id="f-clear">Limpiar filtros</button>`;

  const bind = (id, key, prop = 'value', evt = 'change') => {
    const input = el.querySelector(id);
    input.addEventListener(evt, () => onChange({ [key]: input[prop] }));
  };
  bind('#f-q', 'q', 'value', 'input');
  bind('#f-category', 'category');
  bind('#f-owner', 'owner');
  bind('#f-location', 'location');
  bind('#f-due', 'due');
  bind('#f-returned', 'showReturned', 'checked');

  // Dropdown de estados con múltiple selección.
  const btn = el.querySelector('#f-status-btn');
  const dropdown = el.querySelector('#f-status-dropdown');
  const closeDropdown = () => {
    dropdown.hidden = true;
    btn.setAttribute('aria-expanded', 'false');
  };
  btn.onclick = (e) => {
    e.stopPropagation();
    const open = !dropdown.hidden;
    dropdown.hidden = open;
    btn.setAttribute('aria-expanded', String(!open));
    if (!open) dropdown.querySelector('input')?.focus();
  };
  dropdown.addEventListener('change', () => {
    const checked = [...dropdown.querySelectorAll('input:checked')].map((c) => c.value);
    onChange({ statuses: new Set(checked) });
  });
  // Cerrar al hacer clic afuera.
  document.addEventListener('click', (e) => {
    if (!el.contains(e.target)) closeDropdown();
  });
  el.querySelector('#f-clear').onclick = () => onChange(null);
}

// Actualiza el botón de estado con el recuento/etiqueta seleccionados y sincroniza los checkboxes.
function syncStatusFilter(el, statuses) {
  const dropdown = el.querySelector('#f-status-dropdown');
  if (!dropdown) return;
  dropdown.querySelectorAll('input').forEach((cb) => {
    cb.checked = statuses?.has(cb.value) ?? false;
  });
  const btn = el.querySelector('#f-status-btn');
  if (!btn) return;
  const count = statuses?.size ?? 0;
  if (count === 0) {
    btn.textContent = 'Estado';
    btn.classList.remove('active');
  } else if (count === 1) {
    const val = [...statuses][0];
    btn.textContent = labelOf(STATUSES, val);
    btn.classList.add('active');
  } else {
    btn.textContent = `Estado (${count})`;
    btn.classList.add('active');
  }
}

const valueOptions = (placeholder, values) =>
  `<option value="">${placeholder}</option>${values.map((v) => `<option value="${esc(v)}">${esc(v)}</option>`).join('')}`;

function setValueOptions(select, placeholder, values, active) {
  const list = active && !values.includes(active) ? [...values, active] : values;
  const key = list.join('\u0001');
  if (select.dataset.opts === key) return;
  select.innerHTML = valueOptions(placeholder, list);
  select.dataset.opts = key;
}

// Refleja `filters` en los controles y actualiza las opciones de owner/locación.
export function syncToolbar(el, filters, owners, locations) {
  setValueOptions(el.querySelector('#f-owner'), 'Todos los owners', owners, filters.owner);
  setValueOptions(el.querySelector('#f-location'), 'Todas las locaciones', locations, filters.location);
  const q = el.querySelector('#f-q');
  if (document.activeElement !== q) q.value = filters.q;
  el.querySelector('#f-category').value = filters.category;
  syncStatusFilter(el, filters.statuses);
  el.querySelector('#f-owner').value = filters.owner;
  el.querySelector('#f-location').value = filters.location;
  el.querySelector('#f-due').value = filters.due;
  el.querySelector('#f-returned').checked = filters.showReturned;
}

// Edición inline (solo admin): clic simple abre selector/fecha/texto; doble clic edita los campos de texto libre.
const EDIT_MODES = {
  category: 'click', status: 'click', owner: 'click', location: 'click', dueDate: 'click',
  product: 'dblclick', model: 'dblclick', color: 'dblclick', serial: 'dblclick',
};
const OPEN_DELAY_MS = 250;
let pendingOpen = null;
const cancelPendingOpen = () => {
  clearTimeout(pendingOpen);
  pendingOpen = null;
};

// handlers: { onSort, onSelect, onSelectAll, onOpen(id), onInlineEdit(id, field, cellEl) }
export function renderTable(el, rows, ctx, handlers) {
  const { sort, selected, isAdmin, today } = ctx;
  // `hint`: texto que se antepone al tooltip de edición (p. ej. el estado del vencimiento).
  const edit = (field, cls = '', hint = '') => {
    const mode = isAdmin && EDIT_MODES[field];
    const classes = [cls, mode ? 'cell-edit' : ''].filter(Boolean).join(' ');
    const tip = [hint, mode === 'click' ? 'Clic para editar' : 'Doble clic para editar'].filter(Boolean).join(' · ');
    return `${classes ? ` class="${classes}"` : ''}${mode
      ? ` data-edit="${field}" data-edit-mode="${mode}" title="${esc(tip)}"`
      : ''}`;
  };
  const allSelected = rows.length > 0 && rows.every((r) => selected.has(r.id));
  const head = `<tr>
    ${isAdmin ? `<th class="col-check"><input type="checkbox" id="sel-all" ${allSelected ? 'checked' : ''} aria-label="Seleccionar todos"></th>` : ''}
    ${COLS.map(([k, l]) => `<th data-sort="${k}" class="sortable${sort.key === k ? ` sorted-${sort.dir}` : ''}">${l}</th>`).join('')}
  </tr>`;
  // Admin: el estado va en el tooltip de la celda (para no tapar "Clic para editar"); lector: en el badge.
  const dueBadge = (d, ds) => {
    const label = DUE_STATES[ds] ?? '';
    const attr = isAdmin ? `aria-label="${esc([label, formatDate(d.dueDate)].filter(Boolean).join(': '))}"` : `title="${esc(label)}"`;
    return `<span class="due due-${ds ?? 'none'}" ${attr}>${esc(formatDate(d.dueDate))}</span>`;
  };
  const body = rows.length
    ? rows.map((d) => {
        const ds = dueState(d, today);
        return `<tr data-id="${esc(d.id)}" tabindex="0" class="${selected.has(d.id) ? 'selected' : ''}">
          ${isAdmin ? `<td class="col-check"><input type="checkbox" data-sel="${esc(d.id)}" ${selected.has(d.id) ? 'checked' : ''} aria-label="Seleccionar"></td>` : ''}
          <td${edit('product', 'strong')}>${esc(d.product)}</td>
          <td${edit('category')}>${esc(labelOf(CATEGORIES, d.category))}</td>
          <td${edit('model')}>${esc(d.model)}</td>
          <td${edit('color')}>${esc(d.color)}</td>
          <td${edit('serial', 'mono')}>${esc(d.serial)}</td>
          <td${edit('status')}><span class="pill pill-${esc(d.status)}">${esc(labelOf(STATUSES, d.status))}</span></td>
          <td${edit('owner')}>${esc(d.owner)}</td>
          <td${edit('location')}>${esc(d.location)}</td>
          <td${edit('dueDate', '', d.dueDate ? DUE_STATES[ds] : '')}>${d.dueDate ? dueBadge(d, ds) : ''}</td>
        </tr>`;
      }).join('')
    : `<tr><td class="empty" colspan="${COLS.length + (isAdmin ? 1 : 0)}">No hay equipos que coincidan.</td></tr>`;
  el.innerHTML = `<thead>${head}</thead><tbody>${body}</tbody>`;

  el.querySelectorAll('th[data-sort]').forEach((th) => (th.onclick = () => handlers.onSort(th.dataset.sort)));
  el.querySelector('#sel-all')?.addEventListener('change', (e) => handlers.onSelectAll(e.target.checked, rows.map((r) => r.id)));
  el.querySelectorAll('[data-sel]').forEach((cb) => {
    cb.onclick = (e) => e.stopPropagation();
    cb.onchange = () => handlers.onSelect(cb.dataset.sel, cb.checked);
  });
  el.querySelectorAll('td.col-check').forEach((td) => (td.onclick = (e) => e.stopPropagation()));
  el.querySelectorAll('tbody tr[data-id]').forEach((tr) => {
    const id = tr.dataset.id;
    tr.onclick = (e) => {
      cancelPendingOpen();
      const cell = e.target.closest('td[data-edit]');
      if (cell?.dataset.editMode === 'click') {
        handlers.onInlineEdit(id, cell.dataset.edit, cell);
      } else if (cell?.dataset.editMode === 'dblclick') {
        // Se demora la apertura del panel para que un doble clic no la dispare.
        if (e.detail <= 1) pendingOpen = setTimeout(() => { pendingOpen = null; handlers.onOpen(id); }, OPEN_DELAY_MS);
      } else {
        handlers.onOpen(id);
      }
    };
    tr.ondblclick = (e) => {
      const cell = e.target.closest('td[data-edit]');
      if (cell?.dataset.editMode !== 'dblclick') return;
      cancelPendingOpen();
      window.getSelection()?.removeAllRanges();
      handlers.onInlineEdit(id, cell.dataset.edit, cell);
    };
    tr.onkeydown = (e) => {
      if (e.key === 'Enter' && e.target === tr) handlers.onOpen(id);
    };
  });
}
