/*
  Ficha de recepción y entrega de vehículos.
  Todo funciona en la memoria de la pestaña: no se usa localStorage,
  sessionStorage, IndexedDB, cookies ni conexiones de red.
*/
(function () {
  'use strict';

  // ---------------------------------------------------------------
  // Utilidades
  // ---------------------------------------------------------------
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const SVGNS = 'http://www.w3.org/2000/svg';

  function el(tag, props, ...hijos) {
    const e = document.createElement(tag);
    if (props) {
      for (const [k, v] of Object.entries(props)) {
        if (v === null || v === undefined || v === false) continue;
        if (k === 'class') e.className = v;
        else if (k === 'text') e.textContent = v;
        else if (k === 'style') Object.assign(e.style, v);
        else if (k === 'dataset') Object.assign(e.dataset, v);
        else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v);
        else if (k === 'value' || k === 'checked' || k === 'selected') e[k] = v;
        else e.setAttribute(k, v === true ? '' : v);
      }
    }
    agregar(e, hijos);
    return e;
  }
  function agregar(e, hijos) {
    for (const h of hijos.flat(Infinity)) {
      if (h === null || h === undefined || h === false) continue;
      e.append(h.nodeType ? h : document.createTextNode(String(h)));
    }
  }
  function sv(tag, attrs, ...hijos) {
    const e = document.createElementNS(SVGNS, tag);
    for (const [k, v] of Object.entries(attrs || {})) e.setAttribute(k, v);
    for (const h of hijos.flat()) if (h) e.append(h.nodeType ? h : document.createTextNode(String(h)));
    return e;
  }

  const form = $('#ficha');
  const campo = (name) => form.elements[name];
  function val(name) {
    const c = campo(name);
    if (!c) return '';
    return String(c.value || '').trim();
  }

  function fechaHora(v) {
    if (!v) return '';
    const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(v);
    if (!m) return v;
    return `${m[3]}/${m[2]}/${m[1]} ${m[4]}:${m[5]} h`;
  }
  function ahoraLocal() {
    const d = new Date();
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
  }
  function km(v) {
    if (!v) return '';
    const solo = v.replace(/[.\s]/g, '');
    if (/^\d+$/.test(solo)) return Number(solo).toLocaleString('es-AR') + ' km';
    return v;
  }

  // ---------------------------------------------------------------
  // Catálogos
  // ---------------------------------------------------------------
  const VISTAS = [
    { id: 'izq', nombre: 'Lateral izquierdo', vb: [460, 172] },
    { id: 'der', nombre: 'Lateral derecho', vb: [460, 172] },
    { id: 'fro', nombre: 'Frontal', vb: [320, 200] },
    { id: 'pos', nombre: 'Posterior', vb: [320, 200] },
    { id: 'sup', nombre: 'Superior (capó, techo y baúl)', vb: [460, 190] }
  ];
  const VISTAS_TEXTO = VISTAS.concat([
    { id: 'int', nombre: 'Interior' },
    { id: 'otra', nombre: 'Otra ubicación / sin indicar' }
  ]);
  const nombreVista = (id) => (VISTAS_TEXTO.find((v) => v.id === id) || {}).nombre || '';

  const TIPOS = [
    ['rayon', 'Rayón'], ['golpe', 'Golpe'], ['abolladura', 'Abolladura'],
    ['rotura', 'Rotura'], ['otro', 'Otro']
  ];
  const nombreTipo = (id) => (TIPOS.find((t) => t[0] === id) || [null, ''])[1];

  const OPS = {
    sp: 'Sin particularidades visibles',
    co: 'Con observaciones',
    nv: 'No verificado',
    na: 'No aplica'
  };
  const CHECKLIST = [
    { id: 'carroceria', nombre: 'Carrocería y pintura', ops: ['sp', 'co', 'nv'] },
    { id: 'cristales', nombre: 'Parabrisas y demás cristales', ops: ['sp', 'co', 'nv'] },
    { id: 'opticas', nombre: 'Ópticas', ops: ['sp', 'co', 'nv'] },
    { id: 'espejos', nombre: 'Espejos', ops: ['sp', 'co', 'nv'] },
    { id: 'neumaticos', nombre: 'Neumáticos y llantas', ops: ['sp', 'co', 'nv'] },
    { id: 'interior', nombre: 'Interior y tapizados', ops: ['sp', 'co', 'nv'] },
    { id: 'testigos', nombre: 'Testigos encendidos en el tablero', ops: ['sp', 'co', 'nv'],
      ayuda: 'Si hay testigos encendidos, elegí «Con observaciones» y detallá cuáles.' },
    { id: 'auxilio', nombre: 'Rueda de auxilio, crique y herramientas', ops: ['sp', 'co', 'nv', 'na'] },
    { id: 'accesorios', nombre: 'Accesorios y objetos que quedan en el vehículo', ops: ['sp', 'co', 'nv', 'na'],
      ayuda: 'Detallá en observaciones los accesorios u objetos que quedan en el vehículo.' }
  ];

  const MAX_FOTOS = 6;

  // ---------------------------------------------------------------
  // Estado en memoria
  // ---------------------------------------------------------------
  let danios = [];      // { id, num, vista, x, y, tipo, obs, enDibujo }
  let fotos = [];       // { id, dataUrl, w, h, nota }
  let secuencia = 1;
  let seleccionado = null;
  let hayCambios = false;
  let impresionAutorizada = false;

  function marcarCambios() { hayCambios = true; }

  // ---------------------------------------------------------------
  // Dibujo del vehículo
  // ---------------------------------------------------------------
  const C = { carro: '#f3f5f8', linea: '#1f2a37', vidrio: '#d4dfeb', rueda: '#374151', texto: '#1f2a37' };

  function ladoVehiculo() {
    // Perfil lateral con el frente hacia la izquierda (coordenadas locales 0..440)
    return sv('g', {},
      sv('path', { d: 'M 20 105 L 22 86 Q 25 72 45 68 L 112 60 L 152 28 Q 160 21 174 21 L 300 21 Q 316 22 326 31 L 370 62 L 405 68 Q 426 72 428 90 L 430 108 Q 430 118 420 118 L 375 118 A 30 30 0 0 0 315 118 L 135 118 A 30 30 0 0 0 75 118 L 30 118 Q 20 118 20 105 Z', fill: C.carro, stroke: C.linea, 'stroke-width': 2.5, 'stroke-linejoin': 'round' }),
      sv('path', { d: 'M 160 62 L 186 30 L 245 30 L 245 62 Z', fill: C.vidrio, stroke: C.linea, 'stroke-width': 1.8 }),
      sv('path', { d: 'M 255 30 L 304 30 Q 314 31 321 38 L 350 62 L 255 62 Z', fill: C.vidrio, stroke: C.linea, 'stroke-width': 1.8 }),
      sv('path', { d: 'M 158 64 L 158 116 M 250 30 L 250 116 M 352 64 L 344 116', fill: 'none', stroke: C.linea, 'stroke-width': 1.5 }),
      sv('rect', { x: 206, y: 72, width: 18, height: 5, rx: 2, fill: C.linea }),
      sv('rect', { x: 298, y: 72, width: 18, height: 5, rx: 2, fill: C.linea }),
      sv('path', { d: 'M 150 60 L 140 52 L 136 60 Z', fill: C.linea }),
      sv('rect', { x: 22, y: 78, width: 18, height: 10, rx: 3, fill: '#fff8d6', stroke: C.linea, 'stroke-width': 1.5 }),
      sv('rect', { x: 414, y: 76, width: 14, height: 12, rx: 3, fill: '#f4c2c2', stroke: C.linea, 'stroke-width': 1.5 }),
      sv('circle', { cx: 105, cy: 118, r: 24, fill: C.rueda, stroke: C.linea, 'stroke-width': 2 }),
      sv('circle', { cx: 105, cy: 118, r: 11, fill: '#d1d5db' }),
      sv('circle', { cx: 345, cy: 118, r: 24, fill: C.rueda, stroke: C.linea, 'stroke-width': 2 }),
      sv('circle', { cx: 345, cy: 118, r: 11, fill: '#d1d5db' })
    );
  }

  function frenteVehiculo() {
    return sv('g', {},
      sv('path', { d: 'M 85 12 L 215 12 L 228 24 L 72 24 Z', fill: C.carro, stroke: C.linea, 'stroke-width': 2 }),
      sv('path', { d: 'M 72 26 L 228 26 L 252 70 L 48 70 Z', fill: C.vidrio, stroke: C.linea, 'stroke-width': 2 }),
      sv('path', { d: 'M 28 76 Q 30 70 44 70 L 256 70 Q 270 70 272 76 L 278 138 Q 278 148 268 148 L 32 148 Q 22 148 22 138 Z', fill: C.carro, stroke: C.linea, 'stroke-width': 2.5 }),
      sv('rect', { x: 16, y: 60, width: 24, height: 13, rx: 3, fill: C.carro, stroke: C.linea, 'stroke-width': 1.8 }),
      sv('rect', { x: 260, y: 60, width: 24, height: 13, rx: 3, fill: C.carro, stroke: C.linea, 'stroke-width': 1.8 }),
      sv('rect', { x: 38, y: 84, width: 58, height: 17, rx: 5, fill: '#fff8d6', stroke: C.linea, 'stroke-width': 1.8 }),
      sv('rect', { x: 204, y: 84, width: 58, height: 17, rx: 5, fill: '#fff8d6', stroke: C.linea, 'stroke-width': 1.8 }),
      sv('rect', { x: 112, y: 86, width: 76, height: 26, rx: 4, fill: '#cfd6df', stroke: C.linea, 'stroke-width': 1.8 }),
      sv('rect', { x: 30, y: 118, width: 240, height: 18, rx: 6, fill: 'none', stroke: C.linea, 'stroke-width': 1.8 }),
      sv('rect', { x: 122, y: 120, width: 56, height: 13, fill: '#fff', stroke: C.linea, 'stroke-width': 1.5 }),
      sv('rect', { x: 40, y: 148, width: 40, height: 18, rx: 4, fill: C.rueda }),
      sv('rect', { x: 220, y: 148, width: 40, height: 18, rx: 4, fill: C.rueda })
    );
  }

  function traseraVehiculo() {
    return sv('g', {},
      sv('path', { d: 'M 85 12 L 215 12 L 228 24 L 72 24 Z', fill: C.carro, stroke: C.linea, 'stroke-width': 2 }),
      sv('path', { d: 'M 76 26 L 224 26 L 244 66 L 56 66 Z', fill: C.vidrio, stroke: C.linea, 'stroke-width': 2 }),
      sv('path', { d: 'M 28 76 Q 30 70 44 70 L 256 70 Q 270 70 272 76 L 278 138 Q 278 148 268 148 L 32 148 Q 22 148 22 138 Z', fill: C.carro, stroke: C.linea, 'stroke-width': 2.5 }),
      sv('rect', { x: 16, y: 60, width: 24, height: 13, rx: 3, fill: C.carro, stroke: C.linea, 'stroke-width': 1.8 }),
      sv('rect', { x: 260, y: 60, width: 24, height: 13, rx: 3, fill: C.carro, stroke: C.linea, 'stroke-width': 1.8 }),
      sv('path', { d: 'M 60 76 L 240 76', stroke: C.linea, 'stroke-width': 1.5 }),
      sv('rect', { x: 32, y: 82, width: 60, height: 20, rx: 4, fill: '#f4c2c2', stroke: C.linea, 'stroke-width': 1.8 }),
      sv('rect', { x: 208, y: 82, width: 60, height: 20, rx: 4, fill: '#f4c2c2', stroke: C.linea, 'stroke-width': 1.8 }),
      sv('rect', { x: 120, y: 94, width: 60, height: 17, fill: '#fff', stroke: C.linea, 'stroke-width': 1.5 }),
      sv('rect', { x: 30, y: 120, width: 240, height: 18, rx: 6, fill: 'none', stroke: C.linea, 'stroke-width': 1.8 }),
      sv('rect', { x: 40, y: 148, width: 40, height: 18, rx: 4, fill: C.rueda }),
      sv('rect', { x: 220, y: 148, width: 40, height: 18, rx: 4, fill: C.rueda })
    );
  }

  function superiorVehiculo() {
    return sv('g', {},
      sv('rect', { x: 70, y: 14, width: 50, height: 14, rx: 3, fill: C.rueda }),
      sv('rect', { x: 330, y: 14, width: 50, height: 14, rx: 3, fill: C.rueda }),
      sv('rect', { x: 70, y: 162, width: 50, height: 14, rx: 3, fill: C.rueda }),
      sv('rect', { x: 330, y: 162, width: 50, height: 14, rx: 3, fill: C.rueda }),
      sv('rect', { x: 20, y: 24, width: 420, height: 142, rx: 46, fill: C.carro, stroke: C.linea, 'stroke-width': 2.5 }),
      sv('path', { d: 'M 138 40 L 172 50 L 172 140 L 138 150 Z', fill: C.vidrio, stroke: C.linea, 'stroke-width': 1.8 }),
      sv('rect', { x: 172, y: 50, width: 146, height: 90, rx: 8, fill: '#e6eaf0', stroke: C.linea, 'stroke-width': 1.8 }),
      sv('path', { d: 'M 318 50 L 350 42 L 350 148 L 318 140 Z', fill: C.vidrio, stroke: C.linea, 'stroke-width': 1.8 }),
      sv('path', { d: 'M 60 60 Q 100 95 60 130', fill: 'none', stroke: C.linea, 'stroke-width': 1.2 }),
      sv('rect', { x: 146, y: 12, width: 20, height: 13, rx: 3, fill: C.carro, stroke: C.linea, 'stroke-width': 1.8 }),
      sv('rect', { x: 146, y: 165, width: 20, height: 13, rx: 3, fill: C.carro, stroke: C.linea, 'stroke-width': 1.8 })
    );
  }

  function textoSvg(x, y, t, anchor) {
    return sv('text', { x, y, 'font-size': 13, 'font-family': 'Arial, sans-serif', 'font-weight': 700, fill: C.texto, 'text-anchor': anchor || 'start' }, t);
  }

  function dibujoVista(id) {
    switch (id) {
      case 'izq':
        return sv('g', {}, sv('g', { transform: 'translate(10 40)' }, ladoVehiculo()), textoSvg(14, 22, '← Frente'));
      case 'der':
        return sv('g', {}, sv('g', { transform: 'translate(450 40) scale(-1 1)' }, ladoVehiculo()), textoSvg(446, 22, 'Frente →', 'end'));
      case 'fro':
        return sv('g', { transform: 'translate(10 18)' }, frenteVehiculo());
      case 'pos':
        return sv('g', { transform: 'translate(10 18)' }, traseraVehiculo());
      case 'sup':
        return sv('g', {}, superiorVehiculo(), textoSvg(4, 12, '← Frente'));
    }
    return sv('g', {});
  }

  function crearSvgVista(vista) {
    const [w, h] = vista.vb;
    const svg = sv('svg', { viewBox: `0 0 ${w} ${h}`, xmlns: SVGNS, role: 'img', 'aria-label': `Vista ${vista.nombre}`, 'data-vista': vista.id });
    svg.append(sv('rect', { x: 0, y: 0, width: w, height: h, fill: '#ffffff' }));
    svg.append(dibujoVista(vista.id));
    svg.append(sv('g', { class: 'marcas' }));
    return svg;
  }

  function dibujarMarcas(svg, interactivo) {
    const capa = svg.querySelector('g.marcas');
    while (capa.firstChild) capa.firstChild.remove();
    const vistaId = svg.getAttribute('data-vista');
    for (const d of danios) {
      if (!d.enDibujo || d.vista !== vistaId) continue;
      const sel = interactivo && seleccionado === d.id;
      const g = sv('g', { class: 'marca', 'data-id': d.id });
      if (sel) g.append(sv('circle', { cx: d.x, cy: d.y, r: 19, fill: 'none', stroke: '#ffb000', 'stroke-width': 5 }));
      g.append(sv('circle', { cx: d.x, cy: d.y, r: 13, fill: '#ffffff', stroke: '#b3001b', 'stroke-width': 3.5 }));
      g.append(sv('text', { x: d.x, y: d.y + 5.2, 'text-anchor': 'middle', 'font-size': 15, 'font-weight': 700, 'font-family': 'Arial, sans-serif', fill: '#b3001b' }, String(d.num)));
      capa.append(g);
    }
  }

  // ---------------------------------------------------------------
  // Esquema interactivo en pantalla
  // ---------------------------------------------------------------
  const contEsquemas = $('#esquemas');
  const estadoMarcas = $('#estado-marcas');

  function montarEsquemas() {
    for (const v of VISTAS) {
      const svg = crearSvgVista(v);
      svg.addEventListener('click', (ev) => clicEnVista(ev, svg, v));
      contEsquemas.append(el('figure', { class: 'vista' }, el('figcaption', { text: v.nombre }), svg));
    }
  }

  function clicEnVista(ev, svg, vista) {
    const marca = ev.target.closest && ev.target.closest('.marca');
    if (marca) {
      seleccionar(Number(marca.getAttribute('data-id')), true);
      return;
    }
    const pt = svg.createSVGPoint();
    pt.x = ev.clientX; pt.y = ev.clientY;
    const ctm = svg.getScreenCTM();
    if (!ctm) return;
    const p = pt.matrixTransform(ctm.inverse());
    const [w, h] = vista.vb;
    const x = Math.round(Math.min(Math.max(p.x, 14), w - 14) * 10) / 10;
    const y = Math.round(Math.min(Math.max(p.y, 14), h - 14) * 10) / 10;
    const d = { id: secuencia++, num: 0, vista: vista.id, x, y, tipo: '', obs: '', enDibujo: true };
    danios.push(d);
    renumerar();
    seleccionado = d.id;
    marcarCambios();
    refrescarDanios();
    estadoMarcas.textContent = `Daño N.º ${d.num} agregado en la vista ${vista.nombre}. Elegí el tipo y escribí la observación en la lista.`;
  }

  function renumerar() { danios.forEach((d, i) => { d.num = i + 1; }); }

  function redibujarEsquemas() {
    $$('svg[data-vista]', contEsquemas).forEach((svg) => dibujarMarcas(svg, true));
  }

  function seleccionar(id, enfocar) {
    seleccionado = id;
    redibujarEsquemas();
    $$('.danio', listaDanios).forEach((f) => f.classList.toggle('seleccionado', Number(f.dataset.id) === id));
    const fila = listaDanios.querySelector(`.danio[data-id="${id}"]`);
    if (fila && enfocar) {
      fila.scrollIntoView({ behavior: 'smooth', block: 'center' });
      const sel = fila.querySelector('select[data-campo="tipo"]');
      if (sel) setTimeout(() => sel.focus({ preventScroll: true }), 350);
      const d = danios.find((x) => x.id === id);
      if (d) estadoMarcas.textContent = `Daño N.º ${d.num} seleccionado.`;
    }
  }

  // ---------------------------------------------------------------
  // Lista de daños
  // ---------------------------------------------------------------
  const listaDanios = $('#lista-danios');

  function opcionesSelect(lista, actual, placeholder) {
    const ops = [];
    if (placeholder) ops.push(el('option', { value: '', text: placeholder }));
    for (const [v, t] of lista) ops.push(el('option', { value: v, text: t, selected: v === actual }));
    return ops;
  }

  function refrescarDanios() {
    redibujarEsquemas();
    listaDanios.textContent = '';
    if (!danios.length) {
      listaDanios.append(el('p', { class: 'lista-vacia', text: 'Todavía no se registraron daños.' }));
      return;
    }
    for (const d of danios) {
      const idBase = `danio-${d.id}`;
      const selTipo = el('select', { id: `${idBase}-tipo`, 'data-campo': 'tipo' }, opcionesSelect(TIPOS, d.tipo, 'Elegí el tipo'));
      selTipo.addEventListener('change', () => { d.tipo = selTipo.value; marcarCambios(); });
      const inObs = el('input', { id: `${idBase}-obs`, type: 'text', value: d.obs });
      inObs.addEventListener('input', () => { d.obs = inObs.value; marcarCambios(); });

      let ubicacion;
      if (d.enDibujo) {
        ubicacion = el('p', { class: 'danio-ubic', text: `${nombreVista(d.vista)} · marcado en el dibujo` });
      } else {
        const selVista = el('select', { id: `${idBase}-vista` }, opcionesSelect(VISTAS_TEXTO.map((v) => [v.id, v.nombre]), d.vista, null));
        selVista.addEventListener('change', () => { d.vista = selVista.value; marcarCambios(); });
        ubicacion = el('div', { class: 'campo' }, el('label', { for: `${idBase}-vista`, text: 'Ubicación (registrado por texto)' }), selVista);
      }

      const borrar = el('button', { type: 'button', class: 'boton boton-chico boton-peligro', text: `Eliminar daño N.º ${d.num}` });
      borrar.addEventListener('click', () => {
        if (!window.confirm(`¿Eliminar el daño N.º ${d.num}? Los demás se vuelven a numerar.`)) return;
        danios = danios.filter((x) => x.id !== d.id);
        if (seleccionado === d.id) seleccionado = null;
        renumerar();
        marcarCambios();
        refrescarDanios();
        estadoMarcas.textContent = 'Daño eliminado. La numeración se actualizó.';
      });

      const fila = el('div', { class: 'danio' + (seleccionado === d.id ? ' seleccionado' : ''), dataset: { id: d.id } },
        el('div', { class: 'danio-num', 'aria-hidden': 'true', text: d.num }),
        el('div', { class: 'danio-cuerpo' },
          el('span', { class: 'oculto-visual', text: `Daño número ${d.num}` }),
          ubicacion,
          el('div', { class: 'campo' }, el('label', { for: `${idBase}-tipo`, text: 'Tipo de daño' }), selTipo),
          el('div', { class: 'campo campo-ancho' }, el('label', { for: `${idBase}-obs`, text: 'Observación' }), inObs),
          el('div', { class: 'danio-acciones' }, borrar)
        )
      );
      fila.addEventListener('focusin', () => {
        if (seleccionado !== d.id) { seleccionado = d.id; redibujarEsquemas(); $$('.danio', listaDanios).forEach((f) => f.classList.toggle('seleccionado', f === fila)); }
      });
      listaDanios.append(fila);
    }
  }

  $('#agregar-danio-texto').addEventListener('click', () => {
    const d = { id: secuencia++, num: 0, vista: 'otra', x: null, y: null, tipo: '', obs: '', enDibujo: false };
    danios.push(d);
    renumerar();
    seleccionado = d.id;
    marcarCambios();
    refrescarDanios();
    const sel = listaDanios.querySelector(`.danio[data-id="${d.id}"] select`);
    if (sel) sel.focus();
    estadoMarcas.textContent = `Daño N.º ${d.num} agregado por texto.`;
  });

  // ---------------------------------------------------------------
  // Checklist
  // ---------------------------------------------------------------
  function montarChecklist() {
    const cont = $('#checklist');
    for (const it of CHECKLIST) {
      const opciones = it.ops.map((o) =>
        el('label', { class: 'opcion' }, el('input', { type: 'radio', name: `ck_${it.id}`, value: o }), OPS[o]));
      cont.append(el('fieldset', { class: 'check-item' },
        el('legend', { text: it.nombre }),
        it.ayuda ? el('p', { class: 'ayuda', text: it.ayuda }) : null,
        el('div', { class: 'opciones' }, opciones),
        el('div', { class: 'campo' },
          el('label', { for: `ck_${it.id}_obs`, text: 'Observaciones' }),
          el('input', { type: 'text', id: `ck_${it.id}_obs`, name: `ck_${it.id}_obs` }))
      ));
    }
  }

  // ---------------------------------------------------------------
  // Fotografías
  // ---------------------------------------------------------------
  const inputFotos = $('#input-fotos');
  const contFotos = $('#fotos');
  const estadoFotos = $('#estado-fotos');

  function cargarImagen(url) {
    return new Promise((res, rej) => {
      const img = new Image();
      img.onload = () => res(img);
      img.onerror = () => rej(new Error('imagen'));
      img.src = url;
    });
  }

  async function procesarFoto(archivo) {
    const url = URL.createObjectURL(archivo);
    try {
      const img = await cargarImagen(url);
      const max = 1600;
      const esc = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const w = Math.max(1, Math.round(img.naturalWidth * esc));
      const h = Math.max(1, Math.round(img.naturalHeight * esc));
      const lienzo = document.createElement('canvas');
      lienzo.width = w; lienzo.height = h;
      const ctx = lienzo.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      return { dataUrl: lienzo.toDataURL('image/jpeg', 0.85), w, h };
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  inputFotos.addEventListener('change', async () => {
    const archivos = Array.from(inputFotos.files || []);
    inputFotos.value = '';
    if (!archivos.length) return;
    const lugar = MAX_FOTOS - fotos.length;
    const aProcesar = archivos.slice(0, Math.max(0, lugar));
    const mensajes = [];
    const sobran = archivos.length - Math.max(0, lugar);
    if (sobran > 0) mensajes.push(`Se pueden adjuntar hasta ${MAX_FOTOS} fotos: ${sobran === 1 ? '1 foto no se agregó' : sobran + ' fotos no se agregaron'}.`);
    estadoFotos.textContent = 'Procesando fotos…';
    for (const a of aProcesar) {
      try {
        const r = await procesarFoto(a);
        fotos.push({ id: secuencia++, dataUrl: r.dataUrl, w: r.w, h: r.h, nota: '' });
        marcarCambios();
      } catch (e) {
        mensajes.push(`No se pudo leer el archivo «${a.name}». Probá con una foto JPG o PNG.`);
      }
    }
    estadoFotos.textContent = mensajes.join(' ');
    refrescarFotos();
  });

  function refrescarFotos() {
    contFotos.textContent = '';
    fotos.forEach((f, i) => {
      const idNota = `foto-nota-${f.id}`;
      const nota = el('input', { type: 'text', id: idNota, value: f.nota });
      nota.addEventListener('input', () => { f.nota = nota.value; });
      const borrar = el('button', { type: 'button', class: 'boton boton-chico boton-peligro', text: `Eliminar foto ${i + 1}` });
      borrar.addEventListener('click', () => {
        if (!window.confirm(`¿Eliminar la foto ${i + 1}?`)) return;
        fotos = fotos.filter((x) => x.id !== f.id);
        refrescarFotos();
        estadoFotos.textContent = 'Foto eliminada.';
      });
      contFotos.append(el('figure', { class: 'foto' },
        el('img', { src: f.dataUrl, alt: `Foto ${i + 1} del vehículo` }),
        el('figcaption', { text: `Foto ${i + 1}` }),
        el('div', { class: 'campo' }, el('label', { for: idNota, text: 'Descripción (opcional)' }), nota),
        borrar));
    });
    $('#contador-fotos').textContent = `${fotos.length} de ${MAX_FOTOS} fotos`;
    const lleno = fotos.length >= MAX_FOTOS;
    inputFotos.disabled = lleno;
    $('label[for="input-fotos"]').classList.toggle('opcion-deshabilitada', lleno);
    const chk = $('#incluir_fotos');
    chk.disabled = fotos.length === 0;
    if (!fotos.length) chk.checked = false;
    $('#opcion-fotos').classList.toggle('opcion-deshabilitada', fotos.length === 0);
  }

  // ---------------------------------------------------------------
  // Comportamientos de formulario
  // ---------------------------------------------------------------
  function autoAjustar(t) {
    t.style.height = 'auto';
    t.style.height = (t.scrollHeight + 4) + 'px';
  }

  const CAMPOS_ESTABLECIMIENTO = ['est_nombre', 'est_titular', 'est_cuit', 'est_domicilio', 'est_telefono'];

  form.addEventListener('input', (ev) => {
    const t = ev.target;
    if (t.tagName === 'TEXTAREA') autoAjustar(t);
    if (!CAMPOS_ESTABLECIMIENTO.includes(t.name) && t.name !== 'entrega_modo' && t.name !== 'incluir_fotos') marcarCambios();
    limpiarErrorDe(t);
    actualizarAvisoEntrega();
  });
  form.addEventListener('change', (ev) => {
    const t = ev.target;
    if (!CAMPOS_ESTABLECIMIENTO.includes(t.name) && t.name !== 'entrega_modo' && t.name !== 'incluir_fotos') marcarCambios();
    limpiarErrorDe(t);
    if (t.name === 'pruebas') actualizarPruebas();
    actualizarAvisoEntrega();
  });
  form.addEventListener('submit', (ev) => ev.preventDefault());

  $$('[data-ahora]').forEach((b) => b.addEventListener('click', () => {
    const c = campo(b.dataset.ahora);
    c.value = ahoraLocal();
    c.dispatchEvent(new Event('input', { bubbles: true }));
  }));

  function actualizarPruebas() {
    const v = val('pruebas');
    $('#aviso-no-autoriza').hidden = v !== 'no';
    $('#texto-autorizacion').classList.toggle('texto-atenuado', v === 'no');
  }

  const CAMPOS_ENTREGA = ['retiro_fecha', 'km_salida', 'retira_nombre', 'retira_dni', 'retira_caracter', 'trabajos_realizados', 'restituidos', 'obs_cliente', 'obs_establecimiento'];
  const entregaTieneDatos = () => CAMPOS_ENTREGA.some((n) => val(n));
  function actualizarAvisoEntrega() {
    $('#aviso-entrega').hidden = !(entregaTieneDatos() && val('entrega_modo') === 'blanco');
  }

  window.addEventListener('beforeunload', (ev) => {
    if (!hayCambios && !danios.length && !fotos.length) return;
    ev.preventDefault();
    ev.returnValue = '';
    return '';
  });

  // ---------------------------------------------------------------
  // Limpiar ficha
  // ---------------------------------------------------------------
  $('#boton-limpiar').addEventListener('click', () => {
    const ok = window.confirm('¿Limpiar la ficha?\n\nSe borran los datos del cliente, del vehículo, los daños, las fotos y la entrega. No se pueden recuperar.\nLos datos del establecimiento se conservan.');
    if (!ok) return;
    const est = {};
    CAMPOS_ESTABLECIMIENTO.forEach((n) => { est[n] = campo(n).value; });
    form.reset();
    CAMPOS_ESTABLECIMIENTO.forEach((n) => { campo(n).value = est[n]; });
    danios = []; fotos = []; seleccionado = null;
    refrescarDanios(); refrescarFotos();
    $$('textarea', form).forEach((t) => { t.style.height = ''; });
    limpiarErrores();
    actualizarPruebas(); actualizarAvisoEntrega();
    estadoMarcas.textContent = ''; estadoFotos.textContent = '';
    $('#estado-impresion').textContent = 'La ficha se limpió.';
    $('#area-impresion').textContent = '';
    hayCambios = false;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  // ---------------------------------------------------------------
  // Validación
  // ---------------------------------------------------------------
  const OBLIGATORIOS = [
    ['est_nombre', 'Nombre comercial del establecimiento'],
    ['est_titular', 'Titular o razón social del establecimiento'],
    ['orden', 'Número de orden'],
    ['ingreso_fecha', 'Fecha y hora de ingreso'],
    ['cliente_nombre', 'Nombre y apellido del cliente'],
    ['patente', 'Patente'],
    ['responsable_recepcion', 'Responsable de recepción'],
    ['pruebas', 'Decisión sobre las pruebas de circulación']
  ];
  const resumenErrores = $('#resumen-errores');

  function contenedorDe(name) {
    if (name === 'pruebas') return $('#grupo-pruebas');
    const c = campo(name);
    if (!c) return null;
    if (typeof c.closest === 'function') return c.closest('.campo');
    const primero = c[0];
    return primero ? primero.closest('fieldset') : null;
  }
  function limpiarErrorDe(t) {
    if (!t || !t.name) return;
    const cont = contenedorDe(t.name);
    if (cont && cont.classList.contains('con-error') && val(t.name)) {
      cont.classList.remove('con-error');
      const m = cont.querySelector('.msj-error'); if (m) m.remove();
      const c = campo(t.name); if (c && c.removeAttribute) c.removeAttribute('aria-invalid');
    }
  }
  function limpiarErrores() {
    $$('.con-error').forEach((c) => c.classList.remove('con-error'));
    $$('.msj-error').forEach((m) => m.remove());
    $$('[aria-invalid]').forEach((m) => m.removeAttribute('aria-invalid'));
    resumenErrores.hidden = true;
    resumenErrores.textContent = '';
  }
  function validar() {
    limpiarErrores();
    const faltan = OBLIGATORIOS.filter(([n]) => !val(n));
    if (!faltan.length) return true;
    for (const [n, etiqueta] of faltan) {
      const cont = contenedorDe(n);
      if (!cont) continue;
      cont.classList.add('con-error');
      cont.append(el('p', { class: 'msj-error', text: `⚠ Falta completar: ${etiqueta}.` }));
      const c = campo(n);
      if (c && c.setAttribute) c.setAttribute('aria-invalid', 'true');
    }
    resumenErrores.append(
      el('h2', { text: `⚠ Antes de imprimir, completá ${faltan.length === 1 ? 'este dato' : `estos ${faltan.length} datos`}:` }),
      el('ul', {}, faltan.map(([n, etiqueta]) => el('li', {},
        el('button', { type: 'button', text: etiqueta, onclick: () => irA(n) }))))
    );
    resumenErrores.hidden = false;
    resumenErrores.focus();
    resumenErrores.scrollIntoView({ behavior: 'smooth', block: 'start' });
    return false;
  }
  function irA(n) {
    const cont = contenedorDe(n);
    if (cont) cont.scrollIntoView({ behavior: 'smooth', block: 'center' });
    const c = n === 'pruebas' ? $('input[name="pruebas"]') : campo(n);
    if (c && c.focus) setTimeout(() => c.focus({ preventScroll: true }), 300);
  }

  // ---------------------------------------------------------------
  // Armado del documento impreso
  // ---------------------------------------------------------------
  const MM = 96 / 25.4;
  const sinDato = (v) => v || '—';

  function bloque(clase, ...hijos) { return el('div', { class: 'b ' + clase }, hijos); }
  function titulo(t) { return bloque('b-titulo con-siguiente', el('h2', { text: t })); }
  function subtitulo(t) { return bloque('b-subtitulo con-siguiente', el('h3', { text: t })); }
  function legal(t, conSiguiente) { return bloque('b-legal' + (conSiguiente ? ' con-siguiente' : ''), el('div', { class: 'legal', text: t })); }

  function filasDatos(pares) {
    const out = [];
    for (let i = 0; i < pares.length; i += 2) {
      const par = pares.slice(i, i + 2);
      const fila = el('div', { class: 'fila-datos' }, par.map(([k, v]) =>
        el('div', { class: 'dato' }, el('span', { class: 'dato-et', text: k + ':' }), el('span', { class: 'dato-val', text: sinDato(v) }))));
      if (par.length === 1) fila.style.gridTemplateColumns = '1fr';
      out.push(bloque('b-fila-datos' + (i === 0 ? ' primera' : ''), fila));
    }
    return out;
  }

  function textoLargo(etiqueta, valor) {
    const caja = el('div', { class: 'caja-texto' });
    if (valor) caja.textContent = valor; else caja.append(el('span', { class: 'vacio', text: 'Sin datos consignados.' }));
    const b = bloque('b-texto', caja);
    if (valor) b.dataset.dividir = 'texto';
    return [bloque('b-etiqueta con-siguiente', etiqueta), b];
  }

  let grupoTabla = 0;
  function tabla(columnas, filas) {
    const grupo = 'tabla-' + (++grupoTabla);
    const plantilla = columnas.map((c) => c.w).join(' ');
    const fila = (celdas, extra) => {
      const f = el('div', { class: 't-fila' }, celdas.map((c, i) =>
        el('div', { class: columnas[i].centro ? 't-centro' : null }, c)));
      f.style.gridTemplateColumns = plantilla;
      return f;
    };
    const cab = bloque('b-tabla-cab con-siguiente', fila(columnas.map((c) => c.t)));
    cab.dataset.grupo = grupo;
    cab.dataset.cabecera = '1';
    const out = [cab];
    for (const f of filas) {
      const b = bloque('b-tabla-fila', fila(f));
      b.dataset.grupo = grupo;
      out.push(b);
    }
    return out;
  }

  function firmas(partes) {
    return bloque('b-firmas', el('div', { class: 'firmas' }, partes.map((p) =>
      el('div', { class: 'firma' },
        el('div', { class: 'firma-linea', text: 'Firma — ' + p.rol }),
        el('div', { class: 'firma-dato' }, 'Aclaración: ', p.aclaracion ? el('strong', { text: p.aclaracion }) : el('span', { class: 'relleno' })),
        p.conDni ? el('div', { class: 'firma-dato' }, 'DNI: ', p.dni ? el('strong', { text: p.dni }) : el('span', { class: 'relleno' })) : null
      ))));
  }

  function svgImpreso(vista, anchoMm) {
    const svg = crearSvgVista(vista);
    dibujarMarcas(svg, false);
    const [w, h] = vista.vb;
    svg.style.width = anchoMm + 'mm';
    svg.style.height = (anchoMm * h / w) + 'mm';
    return el('figure', { class: 'vista-imp' }, svg, el('figcaption', { text: vista.nombre }));
  }

  function construirBloques(opciones) {
    grupoTabla = 0;
    const B = [];
    const V = (n) => val(n);
    const vista = (id) => VISTAS.find((v) => v.id === id);

    // Encabezado del establecimiento
    B.push(bloque('b-encabezado',
      el('div', {},
        el('div', { class: 'enc-est-nombre', text: V('est_nombre') }),
        el('div', { class: 'enc-est-dato', text: 'Titular / razón social: ' + V('est_titular') }),
        V('est_cuit') ? el('div', { class: 'enc-est-dato', text: 'CUIT: ' + V('est_cuit') }) : null,
        V('est_domicilio') ? el('div', { class: 'enc-est-dato', text: 'Domicilio: ' + V('est_domicilio') }) : null,
        V('est_telefono') ? el('div', { class: 'enc-est-dato', text: 'Teléfono: ' + V('est_telefono') }) : null,
        el('div', { class: 'enc-titulo', text: 'Ficha de recepción y entrega de vehículo' })
      ),
      el('div', { class: 'enc-caja' },
        el('div', {}, 'Orden N.º ', el('strong', { text: V('orden') })),
        el('div', {}, 'Patente ', el('strong', { text: V('patente').toUpperCase() })),
        el('div', { text: 'Ingreso: ' + fechaHora(V('ingreso_fecha')) })
      )
    ));

    // 1. Recepción
    B.push(titulo('1. Recepción'));
    B.push(...filasDatos([
      ['Número de orden', V('orden')], ['Fecha y hora de ingreso', fechaHora(V('ingreso_fecha'))],
      ['Cliente', V('cliente_nombre')], ['DNI', V('cliente_dni')],
      ['Teléfono', V('cliente_telefono')], ['Correo electrónico', V('cliente_email')],
      ['Carácter', V('caracter')], ['Responsable de recepción', V('responsable_recepcion')]
    ]));
    B.push(...filasDatos([
      ['Patente', V('patente').toUpperCase()], ['Marca', V('marca')],
      ['Modelo', V('modelo')], ['Año', V('anio')],
      ['Color', V('color')], ['Kilometraje de ingreso', km(V('km_ingreso'))],
      ['Nivel de combustible', V('combustible')], ['Llaves entregadas', V('llaves')]
    ]));

    // 2. Trabajo solicitado
    B.push(titulo('2. Trabajo solicitado'));
    B.push(...textoLargo('Motivo de ingreso y falla informada por el cliente', V('motivo')));
    B.push(...textoLargo('Tareas inicialmente autorizadas', V('tareas_autorizadas')));
    B.push(...textoLargo('Observaciones', V('observaciones_trabajo')));
    B.push(legal('Los trabajos y costos adicionales no comprendidos en la autorización inicial deberán ser informados al cliente y contar con su aprobación antes de realizarse.'));

    // 3. Estado de ingreso
    B.push(titulo('3. Estado de ingreso'));
    B.push(subtitulo('Esquema de daños (los números remiten a la tabla de daños)'));
    B.push(bloque('b-vistas', el('div', { class: 'fila-vistas' }, svgImpreso(vista('izq'), 84), svgImpreso(vista('der'), 84))));
    B.push(bloque('b-vistas', el('div', { class: 'fila-vistas' }, svgImpreso(vista('fro'), 58), svgImpreso(vista('pos'), 58))));
    B.push(bloque('b-vistas', el('div', { class: 'fila-vistas' }, svgImpreso(vista('sup'), 96))));

    B.push(subtitulo('Daños registrados'));
    if (danios.length) {
      B.push(...tabla(
        [{ t: 'N.º', w: '11mm', centro: true }, { t: 'Vista / ubicación', w: '38mm' }, { t: 'Tipo', w: '25mm' }, { t: 'En dibujo', w: '17mm', centro: true }, { t: 'Observación', w: '1fr' }],
        danios.map((d) => [String(d.num), nombreVista(d.vista), nombreTipo(d.tipo) || 'Sin especificar', d.enDibujo ? 'Sí' : 'No', d.obs || '—'])
      ));
    } else {
      B.push(bloque('b-nota', el('div', { class: 'vacio', text: 'No se marcaron daños en el esquema ni se registraron daños por texto.' })));
    }

    B.push(subtitulo('Revisión visual'));
    B.push(...tabla(
      [{ t: 'Elemento', w: '62mm' }, { t: 'Estado', w: '48mm' }, { t: 'Observaciones', w: '1fr' }],
      CHECKLIST.map((it) => [it.nombre, OPS[V('ck_' + it.id)] || 'Sin indicar', V('ck_' + it.id + '_obs') || '—'])
    ));
    B.push(legal('El relevamiento describe el estado visible al momento de la recepción y no constituye una revisión técnica integral.'));
    if (fotos.length) {
      B.push(bloque('b-nota', el('div', {
        text: opciones.incluirFotos
          ? `Se tomaron ${fotos.length} fotografía${fotos.length === 1 ? '' : 's'}, incluida${fotos.length === 1 ? '' : 's'} en el anexo fotográfico al final de este ejemplar.`
          : `Se tomaron ${fotos.length} fotografía${fotos.length === 1 ? '' : 's'}, no incluida${fotos.length === 1 ? '' : 's'} en esta impresión.`
      })));
    }

    // 4. Autorización de pruebas
    B.push(titulo('4. Autorización de pruebas de circulación'));
    const decision = V('pruebas');
    const opcion = (valor, texto) => el('div', { class: 'decision-op' + (decision === valor ? ' elegida' : '') },
      el('span', { class: 'casilla', text: decision === valor ? 'X' : '' }), texto);
    B.push(bloque('b-decision con-siguiente', el('div', { class: 'decision' },
      opcion('si', 'Autorizo pruebas de circulación.'),
      opcion('no', 'No autorizo pruebas de circulación.'))));
    if (decision === 'no') {
      B.push(bloque('b-no-aut', el('div', { class: 'no-autorizadas', text: 'PRUEBAS DE CIRCULACIÓN NO AUTORIZADAS' })));
    } else {
      B.push(legal('Autorizo al establecimiento a realizar con el vehículo identificado las pruebas de circulación que resulten necesarias para diagnosticar la falla informada y verificar el resultado de los trabajos autorizados. Las pruebas deberán ser realizadas por personal con licencia de conducir vigente y habilitante para el vehículo, durante el tiempo y recorrido razonablemente necesarios y con cumplimiento de las normas de tránsito. Esta autorización no comprende usos particulares ni ajenos al servicio solicitado, ni implica una renuncia a derechos o una exención de responsabilidad del establecimiento.'));
    }
    B.push(...textoLargo('Límites u observaciones del cliente', V('pruebas_limites')));
    B.push(legal('Declaro ser titular del vehículo o contar con autorización suficiente para entregarlo y solicitar los trabajos y pruebas expresamente indicados en esta ficha.', true));
    B.push(firmas([
      { rol: 'cliente', aclaracion: V('cliente_nombre'), conDni: true, dni: V('cliente_dni') },
      { rol: 'responsable de recepción', aclaracion: V('responsable_recepcion') }
    ]));

    // 5. Constancia de entrega
    B.push(titulo('5. Constancia de entrega'));
    if (opciones.entregaModo === 'datos') {
      B.push(...filasDatos([
        ['Fecha y hora de retiro', fechaHora(V('retiro_fecha'))], ['Kilometraje de salida', km(V('km_salida'))],
        ['Retira', V('retira_nombre')], ['DNI', V('retira_dni')],
        ['Carácter en que retira', V('retira_caracter')]
      ]));
      B.push(...textoLargo('Trabajos realizados o referencia a la documentación correspondiente', V('trabajos_realizados')));
      B.push(...textoLargo('Llaves y accesorios restituidos', V('restituidos')));
      B.push(...textoLargo('Observaciones del cliente', V('obs_cliente')));
      B.push(...textoLargo('Observaciones del establecimiento', V('obs_establecimiento')));
    } else {
      const renglones = (pares, primera) => bloque('b-renglones' + (primera ? ' primera' : ''),
        el('div', { class: 'renglones' }, pares.map((p) => el('div', { class: 'renglon', text: p + ':' }))));
      B.push(renglones(['Fecha y hora de retiro', 'Kilometraje de salida'], true));
      B.push(renglones(['Nombre y apellido de quien retira', 'DNI']));
      B.push(bloque('b-renglones', el('div', { class: 'renglones' },
        el('div', { class: 'renglon renglon-ancho', text: 'Carácter en que retira:   ☐ Titular del vehículo     ☐ Persona autorizada' }))));
      const cajaBlanca = (t, baja) => [bloque('b-etiqueta con-siguiente', t), bloque('b-texto', el('div', { class: 'caja-blanca' + (baja ? ' baja' : '') }))];
      B.push(...cajaBlanca('Trabajos realizados o referencia a la documentación correspondiente'));
      B.push(...cajaBlanca('Llaves y accesorios restituidos', true));
      B.push(...cajaBlanca('Observaciones del cliente', true));
      B.push(...cajaBlanca('Observaciones del establecimiento', true));
    }
    B.push(legal('Se deja constancia de la entrega y recepción del vehículo, las llaves y los accesorios detallados, con las observaciones consignadas. La firma acredita la recepción y no implica renuncia a los derechos que pudieran corresponder.', true));
    const conDatos = opciones.entregaModo === 'datos';
    B.push(firmas([
      { rol: 'quien retira el vehículo', aclaracion: conDatos ? V('retira_nombre') : '', conDni: true, dni: conDatos ? V('retira_dni') : '' },
      { rol: 'por el establecimiento', aclaracion: '' }
    ]));

    // Anexo fotográfico
    if (opciones.incluirFotos && fotos.length) {
      const nueva = titulo(`Anexo fotográfico — Orden N.º ${V('orden')} — Patente ${V('patente').toUpperCase()}`);
      nueva.dataset.saltoAntes = '1';
      B.push(nueva);
      fotos.forEach((f, i) => {
        const maxW = 180, maxH = 108;
        const esc = Math.min(maxW / f.w, maxH / f.h);
        const img = el('img', { src: f.dataUrl, alt: `Foto ${i + 1}` });
        img.style.width = (f.w * esc).toFixed(2) + 'mm';
        img.style.height = (f.h * esc).toFixed(2) + 'mm';
        B.push(bloque('b-foto', el('figure', { class: 'foto-imp' }, img,
          el('figcaption', {},
            el('strong', { text: `Foto ${i + 1} de ${fotos.length}` }),
            ` · Orden N.º ${V('orden')} · Patente ${V('patente').toUpperCase()}`,
            f.nota ? ` · ${f.nota}` : ''))));
      });
    }
    return B;
  }

  function crearPagina(datos) {
    const raiz = el('div', { class: 'pagina' },
      el('div', { class: 'pag-cab' },
        el('div', { class: 'pag-cab-izq' },
          el('div', { class: 'pag-cab-est', text: datos.establecimiento }),
          el('div', { class: 'pag-cab-tit', text: 'Ficha de recepción y entrega de vehículo' })),
        el('div', { class: 'pag-cab-der' },
          el('div', { class: 'pag-ejemplar', text: 'EJEMPLAR PARA EL ESTABLECIMIENTO' }),
          el('div', { class: 'pag-ref' }, 'Orden N.º ', el('strong', { text: datos.orden }), '  ·  Patente ', el('strong', { text: datos.patente })))),
      el('div', { class: 'pag-contenido' }),
      el('div', { class: 'pag-pie' },
        el('span', { class: 'pie-ejemplar', text: 'Ejemplar para el establecimiento' }),
        el('span', { class: 'pie-ref', text: `Orden N.º ${datos.orden} · Patente ${datos.patente}` }),
        el('span', { class: 'pie-pagina', text: 'Página' })));
    return { raiz, cont: raiz.querySelector('.pag-contenido') };
  }

  function paginar(bloques, datos) {
    const medidor = $('#medidor');
    medidor.textContent = '';
    const paginas = [];
    let pag;
    let ultimoGrupo = null;
    const cabeceras = {};

    const nueva = () => { pag = crearPagina(datos); medidor.append(pag.raiz); paginas.push(pag); };
    const limite = () => pag.cont.clientHeight - 2;
    const fondo = (b) => b.offsetTop + b.offsetHeight;
    const cabe = (b) => fondo(b) <= limite();
    const vacia = () => pag.cont.childElementCount === 0;

    function salto(grupo) {
      nueva();
      if (grupo && ultimoGrupo === grupo && cabeceras[grupo]) {
        const c = cabeceras[grupo].cloneNode(true);
        c.classList.remove('con-siguiente');
        const primera = c.querySelector('.t-fila > div');
        if (primera) primera.append(el('span', { class: 'cont-nota', text: ' (cont.)' }));
        pag.cont.append(c);
      }
    }
    function registrar(b) {
      ultimoGrupo = b.dataset.grupo || null;
      if (b.dataset.cabecera) cabeceras[b.dataset.grupo] = b;
    }
    function siguienteCabe(sig) {
      pag.cont.append(sig);
      let ok;
      if (sig.dataset.dividir === 'texto') ok = sig.offsetTop + Math.min(sig.offsetHeight, 22 * MM) <= limite();
      else if (sig.classList.contains('con-siguiente')) ok = fondo(sig) + 10 * MM <= limite();
      else ok = cabe(sig) || sig.offsetHeight > limite() * 0.85;
      sig.remove();
      return ok;
    }

    function dividirTexto(b, sig) {
      const caja = b.querySelector('.caja-texto');
      const tokens = caja.textContent.split(/(\s+)/);
      const prueba = b.cloneNode(true);
      prueba.classList.add('continua');
      const cp = prueba.querySelector('.caja-texto');
      pag.cont.append(prueba);
      let lo = 0, hi = tokens.length;
      while (lo < hi) {
        const mid = Math.ceil((lo + hi) / 2);
        cp.textContent = tokens.slice(0, mid).join('').replace(/\s+$/, '');
        if (cabe(prueba)) lo = mid; else hi = mid - 1;
      }
      const resto = tokens.slice(lo).join('').replace(/^\s+/, '');
      cp.textContent = tokens.slice(0, lo).join('').replace(/\s+$/, '');
      if (lo === 0 || !cp.textContent.trim()) {
        prueba.remove();
        if (vacia()) { pag.cont.append(b); registrar(b); return; }
        salto(null);
        colocar(b, sig);
        return;
      }
      if (!resto) {
        prueba.classList.remove('continua');
        registrar(prueba);
        return;
      }
      registrar(prueba);
      const cont = b.cloneNode(true);
      cont.classList.add('continuacion');
      cont.classList.remove('continua');
      cont.querySelector('.caja-texto').textContent = resto;
      salto(null);
      colocar(cont, sig);
    }

    function colocar(b, sig) {
      if (b.dataset.saltoAntes && !vacia()) salto(null);
      pag.cont.append(b);
      if (cabe(b)) {
        if (b.classList.contains('con-siguiente') && sig && b.previousElementSibling && !siguienteCabe(sig)) {
          b.remove();
          salto(null);
          pag.cont.append(b);
        }
        registrar(b);
        return;
      }
      b.remove();
      if (b.dataset.dividir === 'texto') { dividirTexto(b, sig); return; }
      if (vacia()) { pag.cont.append(b); registrar(b); return; }
      salto(b.dataset.grupo && !b.dataset.cabecera ? b.dataset.grupo : null);
      colocar(b, sig);
    }

    nueva();
    for (let i = 0; i < bloques.length; i++) colocar(bloques[i], bloques[i + 1]);
    const resultado = paginas.map((p) => p.raiz);
    resultado.forEach((r) => r.remove());
    return resultado;
  }

  function construirImpresion() {
    const opciones = {
      entregaModo: val('entrega_modo') || 'blanco',
      incluirFotos: $('#incluir_fotos').checked && fotos.length > 0
    };
    const datos = { establecimiento: val('est_nombre'), orden: val('orden'), patente: val('patente').toUpperCase() };
    const paginas = paginar(construirBloques(opciones), datos);
    const total = paginas.length;
    const area = $('#area-impresion');
    area.textContent = '';
    for (const nombre of ['cliente', 'establecimiento']) {
      paginas.forEach((p, i) => {
        const copia = p.cloneNode(true);
        copia.querySelector('.pag-ejemplar').textContent = `EJEMPLAR PARA EL ${nombre.toUpperCase()}`;
        copia.querySelector('.pie-ejemplar').textContent = `Ejemplar para el ${nombre}`;
        copia.querySelector('.pie-pagina').textContent = `Página ${i + 1} de ${total}`;
        area.append(copia);
      });
    }
    return total;
  }

  function paginaAviso() {
    const p = el('div', { class: 'pagina' }, el('div', { class: 'aviso-imp' },
      el('p', {}, el('strong', { text: 'Para imprimir la ficha usá el botón «Imprimir por duplicado» de la aplicación.' })),
      el('p', { text: 'Así se controlan los datos obligatorios y se generan los dos ejemplares.' })));
    return p;
  }

  window.addEventListener('beforeprint', () => {
    if (!impresionAutorizada) {
      const area = $('#area-impresion');
      area.textContent = '';
      area.append(paginaAviso());
    }
  });
  window.addEventListener('afterprint', () => { impresionAutorizada = false; });

  $('#boton-imprimir').addEventListener('click', () => {
    if (!validar()) return;
    const total = construirImpresion();
    $('#estado-impresion').textContent =
      `Se abrió el diálogo de impresión: 2 ejemplares de ${total} página${total === 1 ? '' : 's'} cada uno (${total * 2} páginas en total). ` +
      'Revisá la vista previa antes de confirmar. Para guardar un PDF, elegí «Guardar como PDF» como destino. ' +
      'Comprobá que la impresión o el archivo hayan quedado bien antes de cerrar esta página.';
    impresionAutorizada = true;
    setTimeout(() => {
      window.print();
      // En algunos navegadores print() no bloquea; afterprint vuelve a deshabilitar la impresión directa.
    }, 50);
  });

  // ---------------------------------------------------------------
  // Inicio
  // ---------------------------------------------------------------
  function iniciar() {
    const cfg = window.ESTABLECIMIENTO || {};
    const mapa = { est_nombre: 'nombreComercial', est_titular: 'titular', est_cuit: 'cuit', est_domicilio: 'domicilio', est_telefono: 'telefono' };
    for (const [n, k] of Object.entries(mapa)) if (cfg[k]) campo(n).value = cfg[k];
    montarEsquemas();
    montarChecklist();
    refrescarDanios();
    refrescarFotos();
    actualizarPruebas();
    actualizarAvisoEntrega();
  }

  // Acceso para las pruebas automáticas (no guarda nada).
  window.__ficha = { construirImpresion, estado: () => ({ danios, fotos }) };

  iniciar();
})();
