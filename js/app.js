// Interface: telas, formulários e ações.
(function (A) {
  'use strict';

  const S = () => A.store.state;
  const save = () => A.store.save();
  const { esc, money, icon } = A;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

  const ui = { tab: 'mes', mes: A.monthKey(), projN: 12 };

  const GOAL_COLORS = ['#3F8CC8', '#1FA08E', '#8B78D6', '#C8743A', '#C4566E', '#B88A2E', '#7FA845'];
  const GOAL_ICONS = ['shield', 'plane', 'bag', 'target', 'car', 'home', 'book', 'phone', 'gift', 'heart', 'dumbbell', 'smile'];

  const cat = (id) => S().categories.find((c) => c.id === id) || { nome: 'Sem categoria', icone: 'dots', cor: '#8C97A6' };
  const goalById = (id) => S().goals.find((g) => g.id === id);
  const cardById = (id) => S().cards.find((c) => c.id === id);
  const activeGoals = () => S().goals.filter((g) => !g.arquivada);
  const CARD_COLORS = ['#8B78D6', '#3F8CC8', '#C8743A', '#1FA08E', '#C4566E', '#B88A2E'];

  function visual(i) {
    if (i.tipo === 'aporte') {
      const g = goalById(i.metaId);
      return { nome: g ? g.nome : 'Meta', icone: g ? g.icone : 'target', cor: g ? g.cor : '#7AA7FF' };
    }
    return cat(i.categoriaId);
  }

  // ======================================================
  // Operações nos dados
  // ======================================================
  function pruneOverrides(r, from) {
    if (!r.overrides) return;
    for (const k of Object.keys(r.overrides)) if (k >= from) delete r.overrides[k];
  }

  function moveChecks(oldKey, newKey, from) {
    const c = S().checks;
    for (const k of Object.keys(c)) {
      if (k < from) continue;
      const i = c[k].indexOf(oldKey);
      if (i >= 0) c[k][i] = newKey;
    }
  }

  function newRecurring(data, inicio, extra = {}) {
    const r = { id: A.uid(), ...data, inicio, fim: null, overrides: {}, ...extra };
    S().recurring.push(r);
    return r;
  }

  // scope: 'month' = só neste mês | 'forward' = deste mês em diante
  function updateRecurring(r, data, scope, m, fim) {
    if (scope === 'month') {
      r.overrides = r.overrides || {};
      r.overrides[m] = { ...data };
      return;
    }
    if (m <= r.inicio) {
      Object.assign(r, data);
      if (fim !== undefined) r.fim = fim;
      pruneOverrides(r, m);
      return;
    }
    const novo = { ...r, ...data, id: A.uid(), inicio: m, overrides: {} };
    if (fim !== undefined) novo.fim = fim;
    if (r.parcelas) novo.parcelaInicial = (r.parcelaInicial || 1) + A.monthsBetween(r.inicio, m);
    r.fim = A.addMonths(m, -1);
    pruneOverrides(r, m);
    S().recurring.push(novo);
    moveChecks('r:' + r.id, 'r:' + novo.id, m);
  }

  function deleteRecurring(r, scope, m) {
    if (scope === 'month') {
      r.overrides = r.overrides || {};
      r.overrides[m] = { skip: true };
      return;
    }
    if (m <= r.inicio) {
      S().recurring = S().recurring.filter((x) => x !== r);
    } else {
      r.fim = A.addMonths(m, -1);
      pruneOverrides(r, m);
    }
  }

  function toggleCheck(key) {
    const c = S().checks;
    const arr = c[ui.mes] || (c[ui.mes] = []);
    const i = arr.indexOf(key);
    if (i >= 0) arr.splice(i, 1);
    else arr.push(key);
    save();
    render();
  }

  // ======================================================
  // Componentes visuais
  // ======================================================
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(t._h);
    t._h = setTimeout(() => t.classList.remove('show'), 2400);
  }

  function openSheet({ title, body, onMount, onClose }) {
    const wrap = document.createElement('div');
    wrap.className = 'sheet-wrap';
    wrap.innerHTML = `
      <div class="sheet-backdrop"></div>
      <section class="sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}">
        <header class="sheet-h">
          <div class="grip"></div>
          <h2>${esc(title)}</h2>
          <button class="icon-btn" data-close aria-label="Fechar">${icon('x')}</button>
        </header>
        <div class="sheet-b">${body}</div>
      </section>`;
    const prevFocus = document.activeElement;
    const sheet = $('.sheet', wrap);
    sheet.tabIndex = -1;
    $('#sheet-root').appendChild(wrap);
    setBackgroundInert(true);
    requestAnimationFrame(() => wrap.classList.add('open'));

    let closed = false;
    const close = () => {
      if (closed) return;
      closed = true;
      wrap.classList.remove('open');
      setTimeout(() => {
        wrap.remove();
        if (!$('#sheet-root').children.length) setBackgroundInert(false);
        if (prevFocus && document.contains(prevFocus)) prevFocus.focus({ preventScroll: true });
      }, 260);
      if (onClose) onClose();
    };
    $('.sheet-backdrop', wrap).onclick = close;
    $('[data-close]', wrap).onclick = close;

    // Teclado: Esc fecha, Tab fica preso dentro do painel
    wrap.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); close(); return; }
      if (e.key !== 'Tab') return;
      const f = $$('button:not([disabled]), input:not([type=hidden]), select, [tabindex="0"]', sheet).filter((x) => !x.closest('[hidden]'));
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    });

    if (onMount) onMount(sheet, close);
    if (!sheet.contains(document.activeElement)) sheet.focus({ preventScroll: true });
    return close;
  }

  function setBackgroundInert(on) {
    document.body.classList.toggle('locked', on);
    ['#view', '.tabbar'].forEach((sel) => {
      const el = $(sel);
      if (!el) return;
      el.inert = on;
      if (on) el.setAttribute('aria-hidden', 'true');
      else el.removeAttribute('aria-hidden');
    });
    // Painéis empilhados: só o de cima recebe foco
    const sheets = $$('#sheet-root .sheet-wrap');
    sheets.forEach((w, i) => (w.inert = i < sheets.length - 1));
  }

  // Pergunta com opções. Devolve o "value" escolhido ou null.
  function ask({ title, message = '', options }) {
    return new Promise((resolve) => {
      const body = `
        ${message ? `<p class="ask-msg">${esc(message)}</p>` : ''}
        <div class="btn-row">
          ${options.map((o, i) => `<button class="btn ${o.danger ? 'danger' : i ? 'ghost' : ''}" data-v="${i}">${esc(o.label)}</button>`).join('')}
          <button class="btn ghost" data-v="-1">Cancelar</button>
        </div>`;
      openSheet({
        title, body,
        onClose: () => resolve(null),
        onMount: (el, close) => {
          $$('[data-v]', el).forEach((b) => (b.onclick = () => {
            const i = Number(b.dataset.v);
            resolve(i >= 0 ? options[i].value : null);
            close();
          }));
        },
      });
    });
  }

  const segBtn = (v, label, cur) => `<button type="button" data-v="${v}" class="${v === cur ? 'on' : ''}">${label}</button>`;

  function itemRow(i, compact) {
    const v = visual(i);
    const parts = [];
    if (i.tipo === 'aporte') parts.push('Guardar na meta');
    else if (!compact && v.nome.toLowerCase() !== String(i.descricao).toLowerCase()) parts.push(v.nome);
    if (i.tipo === 'gasto' && i.pagamento === 'cartao') {
      const c = cardById(i.cartaoId);
      parts.push(c ? c.nome : 'Cartão');
    }
    if (i.parcela) parts.push(`Parcela ${i.parcela}/${i.parcelas}`);
    else if (i.recorrente) parts.push('Todo mês');
    else if (compact) parts.push('Só este mês');
    if (i.ajustado) parts.push('ajustado');
    const label = i.tipo === 'entrada' ? 'Marcar como recebido' : i.tipo === 'aporte' ? 'Marcar como guardado' : 'Marcar como pago';
    return `
      <li class="item ${i.feito ? 'done' : ''}" data-key="${i.key}">
        <button class="check ${i.feito ? 'on' : ''}" data-action="check" aria-label="${label}" aria-pressed="${i.feito}">${icon('check')}</button>
        <button class="row-btn" data-action="edit" aria-label="Editar ${esc(i.descricao)}, ${money(i.valor)}">
          ${compact ? '' : `<span class="ic" style="--c:${v.cor}">${icon(v.icone)}</span>`}
          <span class="item-main">
            <span class="item-t">${esc(i.descricao)}</span>
            <span class="item-s">${esc(parts.join(' · '))}</span>
          </span>
          <span class="item-v num ${i.tipo === 'entrada' ? 'pos' : ''}">${i.tipo === 'entrada' ? '+ ' : ''}${money(i.valor)}</span>
        </button>
      </li>`;
  }

  function goalInfo(g, light) {
    const st = S();
    const cur = A.monthKey();
    const saldo = A.calc.goalSaldo(st, g);
    const mensal = A.calc.aportesDaMeta(st, g.id, cur, false);
    const fixo = A.calc.aporteRecorrente(st, g.id, cur).reduce((a, o) => a + (Number(o.x.d.valor) || 0), 0);
    const pct = g.alvo > 0 ? Math.min(saldo / g.alvo, 1) : 0;
    const prev = light ? null : A.calc.goalForecast(st, g);
    let precisa = null;
    if (g.prazo && saldo < g.alvo) {
      const meses = Math.max(1, A.monthsBetween(cur, g.prazo) + 1);
      precisa = (g.alvo - saldo) / meses;
    }
    const atrasada = prev && g.prazo && prev.status !== 'done' && (prev.status === 'never' || prev.mes > g.prazo);
    return { saldo, mensal, fixo, avulso: Math.max(mensal - fixo, 0), pct, prev, precisa, atrasada };
  }

  function forecastText(prev) {
    if (prev.status === 'done') return 'Meta atingida';
    if (prev.status === 'never') return 'Sem previsão';
    return 'Chega em ' + A.monthShort(prev.mes);
  }

  // ======================================================
  // Tela: Mês
  // ======================================================
  function viewMes() {
    const st = S();
    const m = ui.mes;
    const cur = A.monthKey();
    const s = A.calc.summary(st, m);
    const nome = st.settings.nome;

    let html = `
      <header class="topbar">
        <div>
          <div class="eyebrow">${nome ? 'Olá, ' + esc(nome) : 'Seu mês'}${m > cur ? ' · previsão' : m < cur ? ' · encerrado' : ''}</div>
          <h1>${A.monthLabel(m)}</h1>
        </div>
        <div class="topbar-act">
          ${syncBadge()}
          ${m !== cur ? `<button class="pill" data-action="today">Hoje</button>` : ''}
          <button class="icon-btn" data-action="prev" aria-label="Mês anterior">${icon('chevL')}</button>
          <button class="icon-btn" data-action="next" aria-label="Próximo mês">${icon('chevR')}</button>
        </div>
      </header>`;

    if (!s.items.length) {
      html += `
        <section class="card empty">
          <div class="empty-ic">${icon('wallet')}</div>
          <h3>Nada lançado em ${A.monthName(m).toLowerCase()}</h3>
          <p>Comece pelo salário e pelos gastos fixos. Eles se repetem sozinhos nos próximos meses.</p>
          <button class="btn" data-action="add">${icon('plus')} Adicionar lançamento</button>
        </section>`;
      return html + backupReminder();
    }


    html += `
      <section class="card hero">
        <div class="hero-label">${s.livre >= 0 ? 'Saldo livre do mês' : 'Saldo negativo no mês'}</div>
        <div class="hero-value num ${s.livre < 0 ? 'neg' : ''}">${money(s.livre)}</div>
        <div class="hero-sub">de ${money(s.entradas)} em entradas</div>
      </section>

      ${chartsSection(s)}

      <section class="stats">
        ${stat('arrowUp', 'Entradas', s.entradas, 'var(--green)')}
        ${stat('arrowDown', 'Gastos', s.gastos, 'var(--amber)')}
        ${stat('shield', 'Guardado', s.guardado, 'var(--blue)')}
        ${stat('card', 'Fatura do cartão', s.cartao, 'var(--muted)')}
      </section>`;

    // Progresso de contas pagas
    const contas = s.items.filter((i) => i.tipo !== 'entrada');
    if (contas.length) {
      const feitos = contas.filter((i) => i.feito).length;
      const falta = contas.filter((i) => !i.feito).reduce((a, i) => a + i.valor, 0);
      html += `
        <section class="card progress-card">
          <div class="row-between">
            <span><b>${feitos} de ${contas.length}</b> pagos ou guardados</span>
            <span class="muted num nowrap">${falta > 0 ? 'faltam ' + money(falta) : 'tudo em dia'}</span>
          </div>
          <div class="bar"><span style="width:${(feitos / contas.length) * 100}%;--c:var(--green)"></span></div>
        </section>`;
    }

    // Cartões
    html += cardsSection(s, m, cur);

    // Metas em destaque
    if (activeGoals().length) {
      html += `
        <section class="section">
          <div class="section-h"><h3>Metas</h3><button class="link" data-action="tab" data-tab="metas">Ver todas</button></div>
          <div class="hscroll">
            ${activeGoals().map((g) => {
              const gi = goalInfo(g, true);
              return `
                <button class="card goal-mini" data-action="goal" data-goal="${g.id}">
                  <div class="row-between">
                    <div class="ic sm" style="--c:${g.cor}">${icon(g.icone)}</div>
                    <span class="num pct">${Math.round(gi.pct * 100)}%</span>
                  </div>
                  <div class="goal-mini-t">${esc(g.nome)}</div>
                  <div class="num goal-mini-v">${money(gi.saldo)} <small>de ${money(g.alvo)}</small></div>
                  <div class="bar"><span style="width:${gi.pct * 100}%;--c:${g.cor}"></span></div>
                </button>`;
            }).join('')}
          </div>
        </section>`;
    }

    // Listas: entradas, gastos separados por categoria e o que vai para as metas
    const byValue = (a, b) => b.valor - a.valor;
    const section = (title, total, inner, extra = '') => `
      <section class="section">
        <div class="section-h"><h3>${title}</h3><span class="num">${money(total)}</span></div>
        ${extra}${inner}
      </section>`;

    const entradas = s.items.filter((i) => i.tipo === 'entrada').sort(byValue);
    if (entradas.length) html += section('Entradas', s.entradas, `<ul class="list">${entradas.map((i) => itemRow(i)).join('')}</ul>`);

    const gastos = s.items.filter((i) => i.tipo === 'gasto');
    if (gastos.length) {
      const blocos = A.calc.byCategory(gastos).map(({ id, total }) => {
        const k = cat(id);
        const list = gastos.filter((i) => i.categoriaId === id).sort(byValue);
        const pagos = list.filter((i) => i.feito).length;
        return `
          <div class="cat-group">
            <button class="cat-gh" data-action="catinfo" data-cat="${id}">
              <span class="ic sm" style="--c:${k.cor}">${icon(k.icone)}</span>
              <span class="item-main"><span class="item-t">${esc(k.nome)}</span><span class="item-s">${list.length} ${list.length === 1 ? 'lançamento' : 'lançamentos'} · ${pagos === list.length ? 'tudo pago' : `${pagos} de ${list.length} pagos`}</span></span>
              <span class="num cat-gt">${money(total)}</span>
            </button>
            <ul class="list compact">${list.map((i) => itemRow(i, true)).join('')}</ul>
          </div>`;
      }).join('');
      html += section('Gastos', s.gastos, `<div class="cat-groups">${blocos}</div>`);
    }

    const aportes = s.items.filter((i) => i.tipo === 'aporte').sort(byValue);
    if (aportes.length) html += section('Guardar nas metas', s.guardado, `<ul class="list">${aportes.map((i) => itemRow(i)).join('')}</ul>`);

    return html + backupReminder();
  }

  function stat(ic, label, v, color) {
    return `
      <div class="card stat">
        <div class="stat-l"><span style="color:${color}">${icon(ic)}</span>${label}</div>
        <div class="stat-v num">${money(v)}</div>
      </div>`;
  }

  function backupReminder() {
    const st = S();
    if (!A.store.hasData()) return '';
    const last = st.settings.ultimoBackup ? new Date(st.settings.ultimoBackup) : null;
    const dias = last ? (Date.now() - last.getTime()) / 864e5 : Infinity;
    if (dias < 30) return '';
    return `
      <section class="card notice">
        <div class="ic sm" style="--c:var(--amber)">${icon('download')}</div>
        <div><b>${last ? 'Faz um tempo desde o último backup' : 'Você ainda não fez backup'}</b>
        <p>Seus dados ficam só neste aparelho. Salve uma cópia para não perder nada.</p></div>
        <button class="pill" data-action="backup">Salvar</button>
      </section>`;
  }

  // ---------- Faturas por cartão ----------
  function cardItems(s) {
    const groups = new Map();
    for (const i of s.items) {
      if (i.tipo !== 'gasto' || i.pagamento !== 'cartao') continue;
      const id = cardById(i.cartaoId) ? i.cartaoId : '_';
      if (!groups.has(id)) groups.set(id, []);
      groups.get(id).push(i);
    }
    return groups;
  }

  function cardsSection(s, m, cur) {
    const groups = cardItems(s);
    if (!groups.size) return '';
    const hoje = new Date().getDate();
    const rows = [...groups].map(([id, list]) => {
      const c = cardById(id);
      const total = list.reduce((a, i) => a + i.valor, 0);
      const pago = list.every((i) => i.feito);
      let status, cls = '';
      if (pago) { status = 'Fatura paga'; cls = 'pos'; }
      else if (!c) status = 'Sem cartão definido';
      else if (m !== cur) status = `Vence dia ${c.venc}`;
      else {
        const d = c.venc - hoje;
        if (d < 0) { status = `Venceu dia ${c.venc}`; cls = 'neg'; }
        else if (d === 0) { status = 'Vence hoje'; cls = 'warn'; }
        else if (d <= 5) { status = `Vence em ${d} ${d === 1 ? 'dia' : 'dias'}`; cls = 'warn'; }
        else status = `Vence dia ${c.venc}`;
      }
      const nome = c ? c.nome : 'Cartão de crédito';
      return `
        <li class="item ${pago ? 'done' : ''}" data-card="${id}">
          <button class="check ${pago ? 'on' : ''}" data-action="paycard" aria-label="${pago ? 'Desmarcar' : 'Marcar'} a fatura do ${esc(nome)} como paga" aria-pressed="${pago}">${icon('check')}</button>
          <span class="ic" style="--c:${c ? c.cor : 'var(--muted)'}">${icon('card')}</span>
          <span class="item-main">
            <span class="item-t">${esc(nome)}</span>
            <span class="item-s"><span class="${cls}">${status}</span> · ${list.length} ${list.length === 1 ? 'compra' : 'compras'}</span>
          </span>
          <span class="item-v num">${money(total)}</span>
        </li>`;
    }).join('');
    const extra = !S().cards.length
      ? `<p class="footnote left">Cadastre seus cartões em Ajustes para separar a fatura de cada um e ver o vencimento. <button class="link" data-action="tab" data-tab="ajustes">Cadastrar</button></p>`
      : '';
    return `
      <section class="section">
        <div class="section-h"><h3>Faturas do mês</h3><span class="num">${money(s.cartao)}</span></div>
        <ul class="list">${rows}</ul>${extra}
      </section>`;
  }

  function toggleCard(id) {
    const s = A.calc.summary(S(), ui.mes);
    const list = cardItems(s).get(id) || [];
    const c = S().checks;
    const arr = c[ui.mes] || (c[ui.mes] = []);
    const pago = list.every((i) => i.feito);
    for (const i of list) {
      const k = arr.indexOf(i.key);
      if (pago && k >= 0) arr.splice(k, 1);
      if (!pago && k < 0) arr.push(i.key);
    }
    save();
    render();
    toast(pago ? 'Fatura marcada como não paga' : 'Fatura marcada como paga');
  }

  // ---------- Cartões de Receitas (rosca) e Despesas (barras com ícones) ----------
  const MAX_FATIAS = 8;

  function spendingSegments(s) {
    const cats = A.calc.byCategory(s.items);
    const toSeg = (c) => { const k = cat(c.id); return { id: c.id, nome: k.nome, cor: k.cor, icone: k.icone, v: c.total }; };
    if (cats.length <= MAX_FATIAS) return cats.map(toSeg);
    const rest = cats.slice(MAX_FATIAS - 1);
    return cats.slice(0, MAX_FATIAS - 1).map(toSeg).concat({
      id: '_outros', nome: `Outras ${rest.length} categorias`, cor: '#7A6A56', icone: 'dots',
      v: rest.reduce((a, c) => a + c.total, 0),
    });
  }

  // "R$ 284" ou "R$ 1,2 mil" para caber em cima das barras
  function moneyShort(v) {
    if (v >= 1000) return 'R$ ' + (v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: v >= 10000 ? 0 : 1 }) + ' mil';
    return 'R$ ' + Math.round(v).toLocaleString('pt-BR');
  }

  function ringSvg(segs, total) {
    const R = 40, C = 2 * Math.PI * R, gap = segs.length > 1 ? 2.5 : 0;
    let off = 0;
    const arcs = segs.map((x) => {
      const len = (x.v / total) * C;
      const dash = Math.max(len - gap, 0.6);
      const el = `<circle cx="50" cy="50" r="${R}" style="stroke:${x.cor}" stroke-dasharray="${dash.toFixed(2)} ${(C - dash).toFixed(2)}" stroke-dashoffset="${(-off).toFixed(2)}"><title>${esc(x.nome)}: ${money(x.v)}</title></circle>`;
      off += len;
      return el;
    }).join('');
    return `<svg viewBox="0 0 100 100" aria-hidden="true"><circle class="ring-track" cx="50" cy="50" r="${R}"/>${arcs}</svg>`;
  }

  function chartsSection(s) {
    const mesNome = A.monthName(ui.mes).toLowerCase();
    const ant = A.calc.summary(S(), A.addMonths(ui.mes, -1));

    // Receitas: a rosca é a renda do mês, e cada fatia mostra para onde ela foi
    const entMap = new Map();
    for (const i of s.items) if (i.tipo === 'entrada') entMap.set(i.categoriaId, (entMap.get(i.categoriaId) || 0) + i.valor);
    const fontes = [...entMap].map(([id, v]) => { const k = cat(id); return { id, nome: k.nome, icone: k.icone, cor: k.cor, v }; }).sort((a, b) => b.v - a.v);
    const excesso = Math.max(0, s.gastos + s.guardado - s.entradas);
    const base = Math.max(s.entradas, s.gastos + s.guardado);
    const partes = [
      { nome: 'Despesas', cor: 'var(--amber)', v: s.gastos },
      { nome: 'Guardado', cor: 'var(--blue)', v: s.guardado },
      { nome: 'Livre', cor: 'var(--green)', v: Math.max(s.livre, 0) },
    ];
    const pct = (v) => (s.entradas > 0 ? Math.round((v / s.entradas) * 100) + '%' : '');
    const fontesHtml = `
      <ul class="income-list">
        ${fontes.map((x) => `<li><span class="ic sm" style="--c:${x.cor}">${icon(x.icone)}</span><span>${esc(x.nome)}</span><b class="num">${money(x.v)}</b></li>`).join('')}
      </ul>
      <button class="pill" data-action="add-extra">${icon('plus')} Adicionar renda extra</button>`;
    const receitas = s.entradas > 0 || base > 0
      ? `
        <div class="ring ring-lg" role="img" aria-label="Das receitas de ${money(s.entradas)}: despesas ${pct(s.gastos)}, guardado ${pct(s.guardado)}, livre ${pct(Math.max(s.livre, 0))}">
          ${ringSvg(partes.filter((x) => x.v > 0), base || 1)}
          <div class="ring-c"><small>${s.livre >= 0 ? 'livre' : 'faltando'}</small><b class="num ${s.livre < 0 ? 'neg' : ''}">${pct(Math.abs(s.livre)) || '0%'}</b></div>
        </div>
        <div class="chart-total num">${money(s.entradas)}</div>
        <div class="chart-sub">em receitas de ${mesNome}</div>
        <div class="dots-legend">${partes.map((x) => `<span><i style="--c:${x.cor}"></i>${x.nome} <b class="num">${money(x.v)}</b></span>`).join('')}</div>
        ${excesso > 0 ? `<p class="ring-warn">Despesas e metas passam ${money(excesso)} do que entrou.</p>` : ''}
        ${fontesHtml}`
      : `
        <div class="ring ring-lg"><svg viewBox="0 0 100 100" aria-hidden="true"><circle class="ring-track dashed" cx="50" cy="50" r="40"/></svg></div>
        <div class="chart-total num muted">${money(0)}</div>
        <div class="chart-sub">Nenhuma entrada em ${mesNome}</div>
        <button class="pill" data-action="add-entrada">${icon('plus')} Lançar entrada</button>`;

    // Despesas
    let despesas;
    if (s.gastos > 0) {
      const segs = spendingSegments(s);
      const max = segs[0].v;
      const dif = ant.gastos > 0 ? deltaTotal(s.gastos, ant.gastos) : '';
      despesas = `
        <div class="chart-total num">${money(s.gastos)}</div>
        <div class="chart-sub">em ${mesNome}${dif ? ` · <span class="${s.gastos > ant.gastos ? 'neg' : 'pos'}">${dif}</span>` : ''}</div>
        <div class="cbars" role="list">
          ${segs.map((x) => `
            <button class="cbar" role="listitem" data-action="catinfo" data-cat="${x.id}" style="--c:${x.cor}" aria-label="${esc(x.nome)}: ${money(x.v)}, ${Math.round((x.v / s.gastos) * 100)}% dos gastos">
              <span class="cbar-v num">${moneyShort(x.v)}</span>
              <span class="cbar-col"><i style="height:${Math.max((x.v / max) * 100, 3)}%"></i></span>
              <span class="cbar-ic">${icon(x.icone)}</span>
            </button>`).join('')}
        </div>
        <p class="chart-foot">Toque numa barra para ver os lançamentos da categoria.</p>`;
    } else {
      despesas = `
        <div class="chart-total num muted">${money(0)}</div>
        <div class="chart-sub">Nenhum gasto em ${mesNome}</div>
        <div class="cbars ghost" aria-hidden="true">${['home', 'cart', 'car', 'dumbbell', 'scissors', 'book', 'cloud', 'dots'].map((n, i) => `<span class="cbar"><span class="cbar-v"></span><span class="cbar-col"><i style="height:${[70, 40, 35, 25, 15, 20, 10, 8][i]}%"></i></span><span class="cbar-ic">${icon(n)}</span></span>`).join('')}</div>
        <button class="pill" data-action="add">${icon('plus')} Lançar gasto</button>`;
    }

    return `
      <section class="card chart-card">
        <div class="caps">Receitas</div>
        ${receitas}
      </section>
      <section class="card chart-card">
        <div class="caps">Despesas</div>
        ${despesas}
      </section>`;
  }

  function deltaTotal(v, a) {
    const d = ((v - a) / a) * 100;
    if (Math.abs(d) < 1) return 'igual ao mês anterior';
    return `${d > 0 ? '▲' : '▼'} ${Math.abs(Math.round(d))}% vs mês anterior`;
  }

  // ---------- Detalhe de uma categoria ----------
  function openSpendDetail(id) {
    const st = S();
    const m = ui.mes;
    let ids, nome, cor, icone;
    if (id === '_outros') {
      ids = A.calc.byCategory(A.calc.summary(st, m).items).slice(MAX_FATIAS - 1).map((c) => c.id);
      nome = 'Outras categorias'; cor = '#6E604F'; icone = 'dots';
    } else {
      const c = cat(id);
      ids = [id]; ({ nome, cor, icone } = c);
    }
    const set = new Set(ids);
    const doMes = (k) => A.calc.itemsForMonth(st, k).filter((i) => i.tipo === 'gasto' && set.has(i.categoriaId));
    const itens = doMes(m).sort((a, b) => b.valor - a.valor);
    const total = itens.reduce((a, i) => a + i.valor, 0);
    const gastosMes = A.calc.summary(st, m).gastos;
    const hist = [];
    for (let i = 5; i >= 0; i--) { const k = A.addMonths(m, -i); hist.push({ k, v: doMes(k).reduce((a, x) => a + x.valor, 0) }); }
    const max = Math.max(...hist.map((h) => h.v), 1);
    const comDados = hist.filter((h) => h.v > 0);
    const media = comDados.length ? comDados.reduce((a, h) => a + h.v, 0) / comDados.length : 0;

    const body = `
      <div class="detail-head">
        <span class="ic lg" style="--c:${cor}">${icon(icone)}</span>
        <div><div class="detail-v num">${money(total)}</div><div class="muted small">${gastosMes ? Math.round((total / gastosMes) * 100) : 0}% dos gastos de ${A.monthName(m).toLowerCase()}</div></div>
      </div>
      <div class="mini-chart" role="img" aria-label="Últimos 6 meses: ${hist.map((h) => `${A.monthName(h.k)} ${money(h.v)}`).join(', ')}">
        ${hist.map((h) => `<div class="mini-col"><span class="mini-bar ${h.k === m ? 'cur' : ''}" style="height:${(h.v / max) * 100}%;--c:${cor}"></span><span class="mini-l">${A.monthAbbr(h.k)}</span></div>`).join('')}
      </div>
      <div class="row-between small muted" style="margin-top:8px"><span>Média dos meses com gasto</span><span class="num">${money(media)}</span></div>
      <h4 class="sub-h">Lançamentos em ${A.monthName(m).toLowerCase()}</h4>
      ${itens.length ? `<ul class="list">${itens.map((i) => `
        <li class="item"><span class="item-main"><span class="item-t">${esc(i.descricao)}</span><span class="item-s">${esc([id === '_outros' ? cat(i.categoriaId).nome : '', i.recorrente ? (i.parcela ? `Parcela ${i.parcela}/${i.parcelas}` : 'Todo mês') : 'Só este mês', i.pagamento === 'cartao' ? 'Cartão' : ''].filter(Boolean).join(' · '))}</span></span><span class="item-v num">${money(i.valor)}</span></li>`).join('')}</ul>`
        : '<p class="muted small">Nenhum gasto aqui neste mês.</p>'}
      ${id !== '_outros' ? `<div class="btn-row"><button class="btn ghost" id="d-edit">${icon('tag')} Editar categoria</button></div>` : ''}`;

    openSheet({
      title: nome,
      body,
      onMount: (el, close) => {
        const b = $('#d-edit', el);
        if (b) b.onclick = () => { close(); setTimeout(() => openCategorySheet(cat(id)), 280); };
      },
    });
  }

  // ---------- Gerenciar categorias ----------
  const CAT_ICONS = ['card', 'home', 'cart', 'car', 'dumbbell', 'scissors', 'heart', 'pill', 'book', 'cloud', 'tv', 'phone', 'zap', 'plane', 'bag', 'gift', 'food', 'coffee', 'smile', 'music', 'game', 'paw', 'baby', 'briefcase', 'tag', 'dots'];
  const CAT_COLORS = ['#8B78D6', '#3F8CC8', '#2AA0C0', '#1FA08E', '#78B060', '#8A9A3A', '#B88A2E', '#C8743A', '#B5523E', '#C4566E', '#B0508E', '#7A6A56'];

  function openCategoriesSheet() {
    const st = S();
    const uso = new Map();
    st.recurring.forEach((r) => uso.set(r.categoriaId, (uso.get(r.categoriaId) || 0) + 1));
    st.transactions.forEach((t) => uso.set(t.categoriaId, (uso.get(t.categoriaId) || 0) + 1));
    const row = (c) => `
      <li><button class="row-btn" data-ecat="${c.id}">
        <span class="ic sm" style="--c:${c.cor}">${icon(c.icone)}</span>
        <span class="item-main"><span class="item-t">${esc(c.nome)}</span><span class="item-s">${uso.get(c.id) ? `${uso.get(c.id)} ${uso.get(c.id) === 1 ? 'lançamento' : 'lançamentos'}` : 'Sem lançamentos'}</span></span>
        ${icon('chevR', 'muted')}
      </button></li>`;
    const body = `
      <p class="ask-msg">Toque numa categoria para mudar nome, ícone ou cor. O gráfico de despesas mostra as 7 maiores do mês e junta o resto em "outras".</p>
      <h4 class="sub-h">Gastos</h4>
      <ul class="list menu">${st.categories.filter((c) => c.tipo === 'gasto').map(row).join('')}</ul>
      <h4 class="sub-h">Entradas</h4>
      <ul class="list menu">${st.categories.filter((c) => c.tipo === 'entrada').map(row).join('')}</ul>
      <div class="btn-row"><button class="btn" id="cat-new">${icon('plus')} Nova categoria</button></div>`;
    openSheet({
      title: 'Categorias',
      body,
      onMount: (el, close) => {
        $$('[data-ecat]', el).forEach((b) => (b.onclick = () => { close(); setTimeout(() => openCategorySheet(cat(b.dataset.ecat)), 280); }));
        $('#cat-new', el).onclick = () => { close(); setTimeout(() => openCategorySheet(null), 280); };
      },
    });
  }

  function openCategorySheet(c) {
    const st = S();
    const editing = !!(c && c.id && st.categories.includes(c));
    const f = {
      tipo: editing ? c.tipo : 'gasto',
      icone: editing ? c.icone : 'tag',
      cor: editing ? c.cor : CAT_COLORS[st.categories.length % CAT_COLORS.length],
    };
    const body = `
      <div class="cat-preview"><span class="ic lg" id="k-prev" style="--c:${f.cor}">${icon(f.icone)}</span></div>
      <label class="field"><span>Nome</span><input class="input" id="k-nome" maxlength="32" value="${esc(editing ? c.nome : '')}" placeholder="Ex.: Pets"></label>
      ${editing ? '' : `<div class="field"><span>Tipo</span><div class="seg" data-kseg="tipo">${segBtn('gasto', 'Gasto', f.tipo)}${segBtn('entrada', 'Entrada', f.tipo)}</div></div>`}
      <div class="field"><span>Ícone</span>
        <div class="icon-grid">${CAT_ICONS.map((n) => `<button type="button" data-kicon="${n}" class="${n === f.icone ? 'on' : ''}" aria-label="Ícone ${n}" aria-pressed="${n === f.icone}">${icon(n)}</button>`).join('')}</div>
      </div>
      <div class="field"><span>Cor</span>
        <div class="color-row">${CAT_COLORS.map((x) => `<button type="button" data-kcor="${x}" class="${x === f.cor ? 'on' : ''}" style="--c:${x}" aria-label="Cor ${x}" aria-pressed="${x === f.cor}"></button>`).join('')}</div>
      </div>
      <div class="btn-row">
        <button class="btn" id="k-save">${editing ? 'Salvar categoria' : 'Criar categoria'}</button>
        ${editing && c.id !== 'outros' && c.id !== 'salario' ? `<button class="btn danger" id="k-del">${icon('trash')} Apagar categoria</button>` : ''}
      </div>`;

    openSheet({
      title: editing ? 'Editar categoria' : 'Nova categoria',
      body,
      onMount: (el, close) => {
        const prev = $('#k-prev', el);
        const sync = () => { prev.style.setProperty('--c', f.cor); prev.innerHTML = icon(f.icone); };
        const pick = (attr, key) => $$(`[data-${attr}]`, el).forEach((b) => (b.onclick = () => {
          f[key] = b.dataset[attr];
          $$(`[data-${attr}]`, el).forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); });
          sync();
        }));
        pick('kicon', 'icone'); pick('kcor', 'cor');
        const seg = $('[data-kseg="tipo"]', el);
        if (seg) seg.addEventListener('click', (e) => {
          const b = e.target.closest('button[data-v]'); if (!b) return;
          f.tipo = b.dataset.v;
          $$('button', seg).forEach((x) => x.classList.toggle('on', x === b));
        });

        $('#k-save', el).onclick = () => {
          const nome = $('#k-nome', el).value.trim();
          if (!nome) { toast('Dê um nome para a categoria'); return; }
          const dados = { nome, icone: f.icone, cor: f.cor, tipo: f.tipo };
          if (editing) Object.assign(c, dados, { editada: true });
          else st.categories.push({ id: 'c-' + A.uid(), ...dados, editada: true });
          save(); render(); close();
          toast(editing ? 'Categoria atualizada' : 'Categoria criada');
        };

        const del = $('#k-del', el);
        if (del) del.onclick = async () => {
          const destino = c.tipo === 'entrada' ? 'salario' : 'outros';
          const ok = await ask({
            title: 'Apagar categoria?',
            message: `Os lançamentos de "${c.nome}" passam para "${cat(destino).nome}". Nada é apagado.`,
            options: [{ label: 'Apagar categoria', value: true, danger: true }],
          });
          if (!ok) return;
          const mover = (o) => { if (o && o.categoriaId === c.id) o.categoriaId = destino; };
          st.transactions.forEach(mover);
          st.recurring.forEach((r) => { mover(r); Object.values(r.overrides || {}).forEach(mover); });
          st.categories = st.categories.filter((x) => x !== c);
          if (A.DEFAULT_CATEGORIES.some((d) => d.id === c.id)) st.removedCategories.push(c.id);
          save(); render(); close();
          toast('Categoria apagada');
        };
      },
    });
  }

  // ---------- Tendência: fixos x do mês nos últimos 6 meses ----------
  function trendSection(st, cur) {
    const rows = [];
    for (let i = 5; i >= 0; i--) {
      const k = A.addMonths(cur, -i);
      const s = A.calc.summary(st, k);
      rows.push({ k, fixos: s.fixos, avulsos: s.avulsos, total: s.gastos });
    }
    const comDados = rows.filter((r) => r.total > 0);
    if (!comDados.length) return '';
    const max = Math.max(...rows.map((r) => r.total));
    const media = comDados.reduce((a, r) => a + r.total, 0) / comDados.length;
    return `
      <section class="section">
        <div class="section-h"><h3>Gastos nos últimos 6 meses</h3><span class="num">média ${money(media)}</span></div>
        <div class="card">
          <div class="legend top">
            <span><i style="--c:var(--c-fixo)"></i>Fixos</span>
            <span><i style="--c:var(--c-avulso)"></i>Do mês</span>
            <span class="legend-max num">máx. ${money(max)}</span>
          </div>
          <div class="tbars">
            ${rows.map((r) => `
              <button class="tbar" data-action="goto" data-mes="${r.k}" aria-label="${A.monthLabel(r.k)}: fixos ${money(r.fixos)}, do mês ${money(r.avulsos)}, total ${money(r.total)}" title="${A.monthLabel(r.k)} · fixos ${money(r.fixos)} · do mês ${money(r.avulsos)}">
                <span class="tstack" style="height:${max ? (r.total / max) * 100 : 0}%">
                  ${r.avulsos > 0 ? `<i style="flex:${r.avulsos};--c:var(--c-avulso)"></i>` : ''}
                  ${r.fixos > 0 ? `<i style="flex:${r.fixos};--c:var(--c-fixo)"></i>` : ''}
                </span>
                <span class="tlabel ${r.k === cur ? 'cur' : ''}">${A.monthAbbr(r.k)}</span>
              </button>`).join('')}
          </div>
        </div>
      </section>`;
  }

  // ---------- Cadastro de cartão ----------
  function openCardSheet(c) {
    const st = S();
    const editing = !!c;
    let cor = c ? c.cor : CARD_COLORS[st.cards.length % CARD_COLORS.length];
    const body = `
      <label class="field" style="margin-top:4px"><span>Nome do cartão</span><input class="input" id="c-nome" maxlength="30" value="${esc(c ? c.nome : '')}" placeholder="Ex.: Nubank"></label>
      <label class="field"><span>Dia do vencimento da fatura</span><input class="input num" id="c-venc" inputmode="numeric" maxlength="2" value="${c ? c.venc : ''}" placeholder="Ex.: 10"></label>
      <div class="field"><span>Cor</span>
        <div class="color-row">${CARD_COLORS.map((x) => `<button type="button" data-cor="${x}" class="${x === cor ? 'on' : ''}" style="--c:${x}" aria-label="Cor ${x}" aria-pressed="${x === cor}"></button>`).join('')}</div>
      </div>
      <div class="btn-row">
        <button class="btn" id="c-save">${editing ? 'Salvar cartão' : 'Adicionar cartão'}</button>
        ${editing ? `<button class="btn danger" id="c-del">${icon('trash')} Excluir cartão</button>` : ''}
      </div>`;
    openSheet({
      title: editing ? 'Editar cartão' : 'Novo cartão',
      body,
      onMount: (el, close) => {
        $$('[data-cor]', el).forEach((b) => (b.onclick = () => {
          cor = b.dataset.cor;
          $$('[data-cor]', el).forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); });
        }));
        $('#c-save', el).onclick = () => {
          const nome = $('#c-nome', el).value.trim();
          const venc = parseInt($('#c-venc', el).value, 10);
          if (!nome) { toast('Dê um nome para o cartão'); return; }
          if (!(venc >= 1 && venc <= 31)) { toast('O vencimento precisa ser um dia de 1 a 31'); return; }
          if (c) Object.assign(c, { nome, venc, cor });
          else st.cards.push({ id: A.uid(), nome, venc, cor });
          save(); render(); close();
          toast(editing ? 'Cartão atualizado' : 'Cartão adicionado');
        };
        const del = $('#c-del', el);
        if (del) del.onclick = async () => {
          const ok = await ask({ title: 'Excluir cartão?', message: `As compras feitas no ${c.nome} continuam no app, só sem cartão definido.`, options: [{ label: 'Excluir cartão', value: true, danger: true }] });
          if (!ok) return;
          st.cards = st.cards.filter((x) => x !== c);
          save(); render(); close();
          toast('Cartão excluído');
        };
      },
    });
  }

  // ======================================================
  // Tela: Metas
  // ======================================================
  function viewMetas() {
    const st = S();
    let html = `
      <header class="topbar">
        <div><div class="eyebrow">Reserva, viagens e compras</div><h1>Metas</h1></div>
        <div class="topbar-act"><button class="pill accent" data-action="new-goal">${icon('plus')} Nova meta</button></div>
      </header>`;

    if (!activeGoals().length) {
      return html + `
        <section class="card empty">
          <div class="empty-ic">${icon('target')}</div>
          <h3>Crie sua primeira meta</h3>
          <p>A reserva de emergência é um bom começo. Depois vale separar viagens e coisas que você quer comprar.</p>
          <button class="btn" data-action="new-goal">${icon('plus')} Nova meta</button>
        </section>`;
    }

    const infos = activeGoals().map((g) => ({ g, ...goalInfo(g) }));
    const total = infos.reduce((a, x) => a + x.saldo, 0);
    const mensal = infos.reduce((a, x) => a + x.mensal, 0);

    html += `
      <section class="stats">
        <div class="card stat"><div class="stat-l">Total guardado</div><div class="stat-v num">${money(total)}</div></div>
        <div class="card stat"><div class="stat-l">Para guardar este mês</div><div class="stat-v num">${money(mensal)}</div></div>
      </section>
      <div class="goals">
        ${infos.map(({ g, saldo, fixo, avulso, pct, prev, precisa, atrasada }) => `
          <button class="card goal" data-action="goal" data-goal="${g.id}">
            <div class="goal-top">
              <div class="ic" style="--c:${g.cor}">${icon(g.icone)}</div>
              <div class="goal-name"><b>${esc(g.nome)}</b><span>Meta de ${money(g.alvo)}${g.prazo ? ' até ' + A.monthShort(g.prazo) : ''}</span></div>
              <div class="num pct">${Math.round(pct * 100)}%</div>
            </div>
            <div class="goal-saldo num">${money(saldo)}</div>
            <div class="bar thick"><span style="width:${pct * 100}%;--c:${g.cor}"></span></div>
            <div class="goal-foot">
              <span class="num">${fixo > 0 ? money(fixo) + ' por mês' : 'Sem valor mensal'}</span>
              <span>${forecastText(prev)}</span>
            </div>
            ${avulso > 0 ? `<div class="goal-note num">+ ${money(avulso)} avulso em ${A.monthName(A.monthKey()).toLowerCase()}</div>` : ''}
            ${atrasada && precisa ? `<div class="goal-warn">Para chegar até ${A.monthShort(g.prazo)}, guarde ${money(precisa)} por mês.</div>` : ''}
          </button>`).join('')}
      </div>
      <p class="footnote">O saldo do mês atual só soma os aportes que você marcar como guardados na tela do mês.</p>`;
    return html;
  }

  // ======================================================
  // Tela: Projeção
  // ======================================================
  function viewProj() {
    const st = S();
    const cur = A.monthKey();
    const n = ui.projN;
    const rows = [];
    let acum = 0, guard = 0;
    for (let i = 0; i < n; i++) {
      const k = A.addMonths(cur, i);
      const s = A.calc.summary(st, k);
      acum += s.livre;
      guard += s.guardado;
      rows.push({ k, ...s, acum });
    }
    const last = rows[rows.length - 1].k;
    const maxBase = Math.max(...rows.map((r) => Math.max(r.entradas, r.gastos + r.guardado)), 1);
    const step = n > 12 ? 3 : 1;
    const comValor = n <= 6;

    let html = `
      <header class="topbar">
        <div><div class="eyebrow">Mantendo o plano atual</div><h1>Projeção</h1></div>
      </header>
      <div class="seg" data-proj>
        ${[6, 12, 24].map((v) => `<button data-action="projn" data-n="${v}" class="${v === n ? 'on' : ''}">${v} meses</button>`).join('')}
      </div>
      <section class="stats">
        <div class="card stat"><div class="stat-l">Saldo livre acumulado</div><div class="stat-v num ${acum < 0 ? 'neg' : ''}">${money(acum)}</div></div>
        <div class="card stat"><div class="stat-l">Guardado em metas</div><div class="stat-v num">${money(guard)}</div></div>
      </section>
      <section class="section">
        <div class="section-h"><h3>Para onde vai a renda</h3><span>${A.monthShort(cur)} a ${A.monthShort(last)}</span></div>
        <div class="card">
          <div class="legend top">
            <span><i style="--c:var(--amber)"></i>Despesas</span>
            <span><i style="--c:var(--blue)"></i>Guardado</span>
            <span><i style="--c:var(--green)"></i>Livre</span>
          </div>
          <div class="tbars proj">
            ${rows.map((r, i) => {
              const base = Math.max(r.entradas, r.gastos + r.guardado);
              return `
              <button class="tbar" data-action="goto" data-mes="${r.k}" aria-label="${A.monthLabel(r.k)}: entra ${money(r.entradas)}, despesas ${money(r.gastos)}, guardado ${money(r.guardado)}, livre ${money(r.livre)}" title="${A.monthLabel(r.k)} · livre ${money(r.livre)}">
                ${comValor ? `<span class="cbar-v num ${r.livre < 0 ? 'neg' : ''}">${r.livre < 0 ? '-' : ''}${moneyShort(Math.abs(r.livre)).replace('R$ ', '')}</span>` : ''}
                <span class="pcol"><span class="tstack" style="height:${(base / maxBase) * 100}%">
                  ${r.livre > 0 ? `<i style="flex:${r.livre};--c:var(--green)"></i>` : ''}
                  ${r.guardado > 0 ? `<i style="flex:${r.guardado};--c:var(--blue)"></i>` : ''}
                  ${r.gastos > 0 ? `<i style="flex:${r.gastos};--c:${r.livre < 0 ? 'var(--red)' : 'var(--amber)'}"></i>` : ''}
                </span></span>
                <span class="tlabel ${r.k === cur ? 'cur' : ''}">${i % step === 0 ? A.monthAbbr(r.k) : ''}</span>
              </button>`;
            }).join('')}
          </div>
          <p class="chart-foot">${comValor ? 'O número em cima é o saldo livre do mês. ' : ''}Toque num mês para abrir.</p>
        </div>
      </section>`;

    html += trendSection(st, cur);

    if (activeGoals().length) {
      html += `
        <section class="section">
          <div class="section-h"><h3>Metas em ${A.monthShort(last)}</h3></div>
          <div class="card cats">
            ${activeGoals().map((g) => {
              const v = A.calc.goalPlanejado(st, g, last);
              const p = g.alvo > 0 ? Math.min(v / g.alvo, 1) : 0;
              return `
                <div class="cat-row">
                  <div class="ic sm" style="--c:${g.cor}">${icon(g.icone)}</div>
                  <div>
                    <div class="row-between"><span class="cat-n">${esc(g.nome)}</span><span class="num">${money(v)}</span></div>
                    <div class="bar"><span style="width:${p * 100}%;--c:${g.cor}"></span></div>
                  </div>
                </div>`;
            }).join('')}
          </div>
        </section>`;
    }

    html += `
      <section class="section">
        <div class="section-h"><h3>Mês a mês</h3><span>toque para abrir</span></div>
        <ul class="list">
          ${rows.map((r) => `
            <li><button class="row-btn prow" data-action="goto" data-mes="${r.k}">
              <span class="item-main">
                <span class="item-t">${A.monthLabel(r.k)}</span>
                <span class="item-s num">Gasta ${money(r.gastos)} · Guarda ${money(r.guardado)}</span>
              </span>
              <span class="num prow-v ${r.livre < 0 ? 'neg' : 'pos'}">${money(r.livre)}</span>
            </button></li>`).join('')}
        </ul>
      </section>`;
    return html;
  }

  // ======================================================
  // Tela: Ajustes
  // ======================================================
  function viewAjustes() {
    const st = S();
    const last = st.settings.ultimoBackup ? new Date(st.settings.ultimoBackup).toLocaleDateString('pt-BR') : 'nunca';
    return `
      <header class="topbar"><div><div class="eyebrow">Preferências e dados</div><h1>Ajustes</h1></div></header>

      <section class="section" style="margin-top:0">
        <div class="section-h"><h3>Conta e sincronização</h3></div>
        ${syncRow()}
      </section>

      <section class="card" style="margin-top:22px">
        <label class="field" style="margin-top:0"><span>Como quer ser chamado</span>
          <input class="input" id="set-nome" maxlength="30" value="${esc(st.settings.nome)}" placeholder="Seu nome" autocomplete="given-name">
        </label>
      </section>

      <section class="section">
        <div class="section-h"><h3>Organização</h3></div>
        <ul class="list menu">
          <li><button class="row-btn" data-action="cats"><span class="ic sm" style="--c:var(--accent)">${icon('layers')}</span><span class="item-main"><span class="item-t">Categorias</span><span class="item-s">${st.categories.filter((c) => c.tipo === 'gasto').length} de gasto e ${st.categories.filter((c) => c.tipo === 'entrada').length} de entrada</span></span>${icon('chevR', 'muted')}</button></li>
        </ul>
      </section>

      <section class="section">
        <div class="section-h"><h3>Cartões de crédito</h3><button class="link" data-action="new-card">Adicionar</button></div>
        ${st.cards.length ? `<ul class="list menu">${st.cards.map((c) => `
          <li><button class="row-btn" data-action="card" data-card="${c.id}">
            <span class="ic sm" style="--c:${c.cor}">${icon('card')}</span>
            <span class="item-main"><span class="item-t">${esc(c.nome)}</span><span class="item-s">Vence todo dia ${c.venc}</span></span>
            ${icon('chevR', 'muted')}
          </button></li>`).join('')}</ul>`
          : `<div class="card hint-card">Cadastre seus cartões para ver a fatura de cada um e saber quando vence.</div>`}
      </section>

      <section class="section">
        <div class="section-h"><h3>Seus dados</h3></div>
        <ul class="list menu">
          <li><button class="row-btn" data-action="backup"><span class="ic sm" style="--c:var(--green)">${icon('download')}</span><span class="item-main"><span class="item-t">Salvar backup</span><span class="item-s">Último: ${last}</span></span>${icon('chevR', 'muted')}</button></li>
          <li><button class="row-btn" data-action="import"><span class="ic sm" style="--c:var(--blue)">${icon('upload')}</span><span class="item-main"><span class="item-t">Restaurar backup</span><span class="item-s">Substitui os dados atuais por um arquivo salvo</span></span>${icon('chevR', 'muted')}</button></li>
          <li><button class="row-btn" data-action="sample"><span class="ic sm" style="--c:var(--amber)">${icon('sparkle')}</span><span class="item-main"><span class="item-t">Carregar dados de exemplo</span><span class="item-s">Para explorar o app com valores fictícios</span></span>${icon('chevR', 'muted')}</button></li>
          <li><button class="row-btn" data-action="wipe"><span class="ic sm" style="--c:var(--red)">${icon('trash')}</span><span class="item-main"><span class="item-t neg">Apagar todos os dados</span><span class="item-s">Não dá para desfazer sem um backup</span></span>${icon('chevR', 'muted')}</button></li>
        </ul>
        <input type="file" id="import-file" accept="application/json,.json" hidden>
      </section>

      <section class="section">
        <div class="section-h"><h3>Instalar no iPhone</h3></div>
        <div class="card steps">
          <p><b>1.</b> Abra este endereço no Safari.</p>
          <p><b>2.</b> Toque em Compartilhar e depois em Adicionar à Tela de Início.</p>
          <p><b>3.</b> Use sempre pelo ícone. Os dados do ícone e os do Safari ficam separados.</p>
        </div>
      </section>

      <p class="footnote">Financeiro 2.0 · seus dados ficam só neste aparelho, nada é enviado para a internet.</p>`;
  }

  // ======================================================
  // Formulário de lançamento
  // ======================================================
  function openItemSheet(item, presetTipo, presetCat) {
    const st = S();
    const m = ui.mes;
    const editing = !!item;
    const isRec = item && item.source === 'r';
    const r = isRec ? item.ref : null;
    const f = {
      tipo: item ? item.tipo : presetTipo || 'gasto',
      pagamento: item ? item.pagamento || 'conta' : 'conta',
      rep: isRec ? (r.parcelas ? 'parcelas' : 'mensal') : 'nao',
    };
    const mesNome = A.monthName(m).toLowerCase();

    const body = `
      <div class="seg ${editing ? 'locked' : ''}" data-seg="tipo">
        ${segBtn('gasto', 'Gasto', f.tipo)}${segBtn('entrada', 'Entrada', f.tipo)}${segBtn('aporte', 'Guardar', f.tipo)}
      </div>
      <div class="money-wrap"><span class="money-prefix">R$</span><input class="input money-input num" id="f-valor" inputmode="numeric" data-money placeholder="0,00" value="${item ? A.moneyInput(item.valor) : ''}" autocomplete="off" aria-label="Valor em reais"></div>
      <label class="field"><span>Descrição</span><input class="input" id="f-desc" maxlength="60" value="${esc(item ? item.descricao : '')}" placeholder="Ex.: Academia"></label>
      <div class="field" data-show="cat"><span>Categoria</span><input type="hidden" id="f-cat"><div id="f-catgrid" class="cat-picker"></div></div>
      <label class="field" data-show="meta"><span>Para qual meta</span><select class="input" id="f-meta">
        ${activeGoals().map((g) => `<option value="${g.id}" ${item && item.metaId === g.id ? 'selected' : ''}>${esc(g.nome)}</option>`).join('')}
      </select></label>
      <div class="hint" data-show="nometa">Você ainda não tem metas. Crie uma na aba Metas para começar a guardar.</div>
      <div class="field" data-show="pag"><span>Forma de pagamento</span>
        <div class="seg" data-seg="pagamento">${segBtn('conta', 'Débito ou Pix', f.pagamento)}${segBtn('cartao', 'Cartão de crédito', f.pagamento)}</div>
      </div>
      <label class="field" data-show="card"><span>Qual cartão</span><select class="input" id="f-card">
        ${st.cards.map((c) => `<option value="${c.id}" ${item && item.cartaoId === c.id ? 'selected' : ''}>${esc(c.nome)} · vence dia ${c.venc}</option>`).join('')}
      </select></label>
      <div class="field" data-show="rep"><span>Repetição</span>
        <div class="seg" data-seg="rep">${segBtn('nao', 'Só este mês', f.rep)}${segBtn('mensal', 'Todo mês', f.rep)}${segBtn('parcelas', 'Parcelado', f.rep)}</div>
      </div>
      <div class="field" data-show="nparc"><span>Em quantas vezes (o valor acima é o de cada parcela)</span>
        <div class="parc-grid" id="f-parcs">${[2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((n) => `<button type="button" data-parc="${n}" aria-pressed="false">${n}x</button>`).join('')}<button type="button" data-parc="outro" aria-pressed="false">Outro</button></div>
        <input class="input" id="f-parc" inputmode="numeric" placeholder="Quantas parcelas? (13 a 120)" hidden style="margin-top:10px">
        <div class="hint" id="f-parc-hint" hidden></div>
      </div>
      <label class="field" data-show="fim"><span>Termina em (opcional)</span><input class="input" type="month" id="f-fim" value="${r && r.fim && !r.parcelas ? r.fim : ''}" min="${m}"></label>
      ${isRec ? `<div class="hint">${r.parcelas ? `Parcelado em ${r.parcelas}x desde ${A.monthShort(r.inicio)}.` : `Repete todo mês desde ${A.monthShort(r.inicio)}.`} Ao salvar, você escolhe se a mudança vale só para ${mesNome} ou daqui para frente.</div>` : ''}
      <div class="btn-row">
        <button class="btn" id="f-save">${editing ? 'Salvar alterações' : 'Adicionar'}</button>
        ${editing ? `<button class="btn danger" id="f-del">${icon('trash')} Excluir</button>` : ''}
      </div>`;

    const title = editing ? 'Editar lançamento' : 'Novo lançamento · ' + A.monthShort(m);

    openSheet({
      title, body,
      onMount: (el, close) => {
        const catSel = $('#f-cat', el);

        const grid = $('#f-catgrid', el);
        function fillCats() {
          const tipoCat = f.tipo === 'entrada' ? 'entrada' : 'gasto';
          const list = st.categories.filter((c) => c.tipo === tipoCat);
          const current = catSel.value || (item && item.categoriaId) || presetCat || (tipoCat === 'entrada' ? 'salario' : 'outros');
          const val = list.some((c) => c.id === current) ? current : list[0].id;
          catSel.value = val;
          grid.innerHTML = list.map((c) => `<button type="button" class="tile ${c.id === val ? 'on' : ''}" data-catpick="${c.id}" style="--c:${c.cor}" aria-pressed="${c.id === val}"><span class="tile-ic">${icon(c.icone)}</span><span class="tile-n">${esc(c.nome)}</span></button>`).join('');
          $('#f-desc', el).placeholder = 'Ex.: ' + cat(val).nome;
        }
        grid.addEventListener('click', (e) => {
          const b = e.target.closest('[data-catpick]');
          if (!b) return;
          catSel.value = b.dataset.catpick;
          $$('[data-catpick]', grid).forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); });
          $('#f-desc', el).placeholder = 'Ex.: ' + cat(b.dataset.catpick).nome;
        });

        function sync() {
          const show = {
            cat: f.tipo !== 'aporte',
            meta: f.tipo === 'aporte' && activeGoals().length > 0,
            nometa: f.tipo === 'aporte' && !activeGoals().length,
            pag: f.tipo === 'gasto',
            card: f.tipo === 'gasto' && f.pagamento === 'cartao' && st.cards.length > 0,
            rep: !isRec,
            nparc: !isRec && f.rep === 'parcelas',
            fim: (isRec && !r.parcelas) || (!isRec && f.rep === 'mensal'),
          };
          $$('[data-show]', el).forEach((x) => (x.hidden = !show[x.dataset.show]));
        }

        $$('[data-seg]', el).forEach((seg) => {
          seg.addEventListener('click', (e) => {
            const b = e.target.closest('button[data-v]');
            if (!b || seg.classList.contains('locked')) return;
            f[seg.dataset.seg] = b.dataset.v;
            $$('button', seg).forEach((x) => x.classList.toggle('on', x === b));
            if (seg.dataset.seg === 'tipo') { catSel.value = ''; fillCats(); }
            sync();
          });
        });

        fillCats();
        sync();

        // Parcelas: escolhe num botão e mostra o total
        const parcHint = () => {
          const h = $('#f-parc-hint', el);
          const n = f.parc === 'outro' ? parseInt($('#f-parc', el).value, 10) : Number(f.parc);
          const v = A.parseMoney($('#f-valor', el).value);
          if (!(n >= 2) || !(v > 0)) { h.hidden = true; return; }
          h.hidden = false;
          h.textContent = `${n}x de ${money(v)} · total ${money(v * n)} · última parcela em ${A.monthShort(A.addMonths(m, n - 1))}`;
        };
        $('#f-parcs', el).addEventListener('click', (e) => {
          const b = e.target.closest('[data-parc]'); if (!b) return;
          f.parc = b.dataset.parc;
          $$('[data-parc]', el).forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); });
          const outro = $('#f-parc', el);
          outro.hidden = f.parc !== 'outro';
          if (f.parc === 'outro') outro.focus();
          parcHint();
        });
        $('#f-parc', el).addEventListener('input', parcHint);
        $('#f-valor', el).addEventListener('input', parcHint);
        if (!editing) setTimeout(() => $('#f-valor', el).focus(), 300);

        $('#f-save', el).onclick = async () => {
          const valor = A.parseMoney($('#f-valor', el).value);
          if (!(valor > 0)) { toast('Informe um valor maior que zero'); return; }
          if (f.tipo === 'aporte' && !activeGoals().length) { toast('Crie uma meta primeiro'); return; }

          const categoriaId = f.tipo === 'aporte' ? null : catSel.value;
          const metaId = f.tipo === 'aporte' ? $('#f-meta', el).value : null;
          const descricao = $('#f-desc', el).value.trim() || (f.tipo === 'aporte' ? goalById(metaId).nome : cat(categoriaId).nome);
          const noCartao = f.tipo === 'gasto' && f.pagamento === 'cartao';
          const data = { tipo: f.tipo, descricao, valor, categoriaId, metaId, pagamento: f.tipo === 'gasto' ? f.pagamento : 'conta', cartaoId: noCartao && st.cards.length ? $('#f-card', el).value : null };
          const fim = $('#f-fim', el).value || null;
          if (fim && fim < m) { toast('O mês final precisa ser este mês ou depois'); return; }

          let nParc = 0;
          if (!isRec && f.rep === 'parcelas') {
            nParc = f.parc === 'outro' ? parseInt($('#f-parc', el).value, 10) : Number(f.parc);
            if (!f.parc) { toast('Escolha em quantas vezes'); return; }
            if (!(nParc >= 2 && nParc <= 120)) { toast('O número de parcelas vai de 2 a 120'); return; }
          }

          if (isRec) {
            const scope = await ask({
              title: 'Aplicar alteração',
              message: `"${item.descricao}" se repete. Onde a mudança deve valer?`,
              options: [
                { label: `Só em ${mesNome}`, value: 'month' },
                { label: 'Neste mês e nos próximos', value: 'forward' },
              ],
            });
            if (!scope) return;
            updateRecurring(r, data, scope, m, r.parcelas ? undefined : fim);
          } else {
            if (item) st.transactions = st.transactions.filter((t) => t !== item.ref);
            if (f.rep === 'nao') {
              if (item) Object.assign(item.ref, data), st.transactions.push(item.ref);
              else st.transactions.push({ id: A.uid(), mes: m, ...data });
            } else if (f.rep === 'mensal') {
              const nr = newRecurring(data, m, { fim });
              if (item) moveChecks(item.key, 'r:' + nr.id, m);
            } else {
              const nr = newRecurring(data, m, { parcelas: nParc, fim: A.addMonths(m, nParc - 1) });
              if (item) moveChecks(item.key, 'r:' + nr.id, m);
            }
          }
          save();
          render();
          close();
          toast(editing ? 'Alterações salvas' : 'Lançamento adicionado');
        };

        const del = $('#f-del', el);
        if (del) del.onclick = async () => {
          if (isRec) {
            const scope = await ask({
              title: 'Excluir lançamento',
              message: `"${item.descricao}" se repete. O que deseja excluir?`,
              options: [
                { label: `Só em ${mesNome}`, value: 'month' },
                { label: 'Este mês e os próximos', value: 'forward', danger: true },
              ],
            });
            if (!scope) return;
            deleteRecurring(r, scope, m);
          } else {
            const ok = await ask({ title: 'Excluir lançamento?', message: item.descricao, options: [{ label: 'Excluir', value: true, danger: true }] });
            if (!ok) return;
            st.transactions = st.transactions.filter((t) => t !== item.ref);
          }
          save();
          render();
          close();
          toast('Lançamento excluído');
        };
      },
    });
  }

  // ======================================================
  // Formulário de meta
  // ======================================================
  function openGoalSheet(g) {
    const st = S();
    const cur = A.monthKey();
    const editing = !!g;
    const saldoAtual = g ? A.calc.goalSaldo(st, g) : 0;
    const recs = g ? A.calc.aporteRecorrente(st, g.id, cur) : [];
    const mensalAtual = recs.reduce((a, o) => a + (Number(o.x.d.valor) || 0), 0);
    let iconSel = g ? g.icone : 'target';

    const body = `
      <label class="field" style="margin-top:4px"><span>Nome da meta</span><input class="input" id="g-nome" maxlength="40" value="${esc(g ? g.nome : '')}" placeholder="Ex.: Reserva de emergência"></label>
      <div class="field"><span>Ícone</span>
        <div class="icon-grid">${GOAL_ICONS.map((n) => `<button type="button" data-icon="${n}" class="${n === iconSel ? 'on' : ''}" aria-label="${n}">${icon(n)}</button>`).join('')}</div>
      </div>
      <div class="grid2">
        <label class="field"><span>Valor da meta</span><input class="input num" id="g-alvo" inputmode="numeric" data-money value="${g ? A.moneyInput(g.alvo) : ''}" placeholder="10.000,00"></label>
        <label class="field"><span>Já tenho guardado</span><input class="input num" id="g-saldo" inputmode="numeric" data-money value="${A.moneyInput(saldoAtual)}"></label>
      </div>
      <div class="grid2">
        <label class="field"><span>Guardar por mês</span><input class="input num" id="g-mensal" inputmode="numeric" data-money value="${mensalAtual ? A.moneyInput(mensalAtual) : ''}" placeholder="0,00"></label>
        <label class="field"><span>Prazo (opcional)</span><input class="input" type="month" id="g-prazo" value="${g && g.prazo ? g.prazo : ''}" min="${cur}"></label>
      </div>
      <div class="hint" id="g-hint"></div>
      <div class="btn-row">
        <button class="btn" id="g-save">${editing ? 'Salvar meta' : 'Criar meta'}</button>
        ${editing ? `<button class="btn danger" id="g-del">${icon('trash')} Excluir meta</button>` : ''}
      </div>`;

    openSheet({
      title: editing ? 'Editar meta' : 'Nova meta',
      body,
      onMount: (el, close) => {
        const val = (id) => A.parseMoney($(id, el).value);

        function hint() {
          const alvo = val('#g-alvo') || 0;
          const saldo = val('#g-saldo') || 0;
          const mensal = val('#g-mensal') || 0;
          const prazo = $('#g-prazo', el).value;
          const falta = alvo - saldo;
          const h = $('#g-hint', el);
          if (!(alvo > 0)) { h.hidden = true; return; }
          h.hidden = false;
          if (falta <= 0) { h.textContent = 'Você já atingiu esse valor.'; return; }
          const parts = [];
          if (mensal > 0) {
            const meses = Math.ceil(falta / mensal);
            parts.push(`Guardando ${money(mensal)} por mês, você chega lá em ${A.monthLabel(A.addMonths(cur, meses - 1)).toLowerCase()} (${meses} ${meses === 1 ? 'mês' : 'meses'}).`);
          }
          if (prazo) {
            const n = Math.max(1, A.monthsBetween(cur, prazo) + 1);
            parts.push(`Para chegar até ${A.monthShort(prazo)}, são ${money(falta / n)} por mês.`);
          }
          if (!parts.length) parts.push(`Faltam ${money(falta)}. Defina quanto guardar por mês para ver a previsão.`);
          h.textContent = parts.join(' ');
        }

        $$('[data-icon]', el).forEach((b) => (b.onclick = () => {
          iconSel = b.dataset.icon;
          $$('[data-icon]', el).forEach((x) => x.classList.toggle('on', x === b));
        }));
        $$('input', el).forEach((i) => i.addEventListener('input', hint));
        hint();

        $('#g-save', el).onclick = () => {
          const nome = $('#g-nome', el).value.trim();
          const alvo = val('#g-alvo');
          const saldo = val('#g-saldo') || 0;
          const mensal = val('#g-mensal') || 0;
          const prazo = $('#g-prazo', el).value || null;
          if (!nome) { toast('Dê um nome para a meta'); return; }
          if (!(alvo > 0)) { toast('Informe o valor da meta'); return; }

          if (!editing) {
            const ng = { id: A.uid(), nome, icone: iconSel, cor: GOAL_COLORS[st.goals.length % GOAL_COLORS.length], alvo, saldoInicial: saldo, inicio: cur, prazo };
            st.goals.push(ng);
            if (mensal > 0) newRecurring({ tipo: 'aporte', descricao: nome, valor: mensal, categoriaId: null, metaId: ng.id, pagamento: 'conta' }, cur);
          } else {
            const oldNome = g.nome;
            Object.assign(g, { nome, icone: iconSel, alvo, prazo });
            g.saldoInicial = (Number(g.saldoInicial) || 0) + (saldo - saldoAtual);
            st.recurring.forEach((r) => { if (r.metaId === g.id && r.descricao === oldNome) r.descricao = nome; });
            if (Math.abs(mensal - mensalAtual) > 0.001) {
              if (recs.length) {
                if (mensal > 0) updateRecurring(recs[0].r, { valor: mensal }, 'forward', cur);
                else deleteRecurring(recs[0].r, 'forward', cur);
                recs.slice(1).forEach((o) => deleteRecurring(o.r, 'forward', cur));
              } else if (mensal > 0) {
                newRecurring({ tipo: 'aporte', descricao: nome, valor: mensal, categoriaId: null, metaId: g.id, pagamento: 'conta' }, cur);
              }
            }
          }
          save();
          render();
          close();
          toast(editing ? 'Meta atualizada' : 'Meta criada');
        };

        const del = $('#g-del', el);
        if (del) del.onclick = async () => {
          const escolha = await ask({
            title: 'Remover meta',
            message: `Arquivar tira "${g.nome}" da lista e para os aportes a partir deste mês, mantendo o histórico dos meses passados. Excluir apaga a meta e todos os aportes, inclusive os antigos.`,
            options: [
              { label: 'Arquivar e manter o histórico', value: 'arq' },
              { label: 'Excluir meta e aportes', value: 'del', danger: true },
            ],
          });
          if (!escolha) return;
          if (escolha === 'arq') {
            g.arquivada = true;
            st.recurring.filter((r) => r.metaId === g.id).forEach((r) => deleteRecurring(r, 'forward', cur));
            st.transactions = st.transactions.filter((t) => !(t.metaId === g.id && t.mes >= cur));
          } else {
            st.goals = st.goals.filter((x) => x !== g);
            st.recurring = st.recurring.filter((r) => r.metaId !== g.id);
            st.transactions = st.transactions.filter((t) => t.metaId !== g.id);
          }
          save();
          render();
          close();
          toast(escolha === 'arq' ? 'Meta arquivada' : 'Meta excluída');
        };
      },
    });
  }

  // ======================================================
  // Boas-vindas
  // ======================================================
  function openOnboarding() {
    const body = `
      <p class="ask-msg">Responda o básico e o app monta seu mês. Tudo pode ser mudado depois.</p>
      <label class="field"><span>Como quer ser chamado (opcional)</span><input class="input" id="o-nome" maxlength="30" autocomplete="given-name"></label>
      <label class="field"><span>Salário líquido por mês</span><input class="input num" id="o-sal" inputmode="numeric" data-money placeholder="0,00"></label>
      <div class="grid2">
        <label class="field"><span>Já tenho na reserva</span><input class="input num" id="o-res" inputmode="numeric" data-money placeholder="0,00"></label>
        <label class="field"><span>Meta da reserva</span><input class="input num" id="o-meta" inputmode="numeric" data-money value="10.000,00"></label>
      </div>
      <label class="field"><span>Quanto quer guardar por mês na reserva</span><input class="input num" id="o-mensal" inputmode="numeric" data-money placeholder="0,00"></label>
      <div class="btn-row">
        <button class="btn" id="o-go">Começar</button>
        <button class="btn ghost" id="o-sample">${icon('sparkle')} Explorar com dados de exemplo</button>
        <button class="btn ghost" id="o-login">${icon('cloud')} Já tenho conta na nuvem</button>
        <button class="link center" id="o-skip">Pular e começar do zero</button>
      </div>`;

    openSheet({
      title: 'Bem-vindo ao Financeiro',
      body,
      onMount: (el, close) => {
        const val = (id) => A.parseMoney($(id, el).value) || 0;
        $('#o-go', el).onclick = () => {
          const st = S();
          const m = A.monthKey();
          st.settings.nome = $('#o-nome', el).value.trim();
          const sal = val('#o-sal');
          if (sal > 0) newRecurring({ tipo: 'entrada', descricao: 'Salário', valor: sal, categoriaId: 'salario', metaId: null, pagamento: 'conta' }, m);
          const alvo = val('#o-meta');
          if (alvo > 0) {
            const g = { id: A.uid(), nome: 'Reserva de emergência', icone: 'shield', cor: GOAL_COLORS[0], alvo, saldoInicial: val('#o-res'), inicio: m, prazo: null };
            st.goals.push(g);
            const mensal = val('#o-mensal');
            if (mensal > 0) newRecurring({ tipo: 'aporte', descricao: g.nome, valor: mensal, categoriaId: null, metaId: g.id, pagamento: 'conta' }, m);
          }
          st.onboarded = true;
          save();
          render();
          close();
          toast('Pronto. Agora adicione seus gastos fixos no botão +');
        };
        $('#o-sample', el).onclick = () => {
          A.store.state = A.sampleState();
          save();
          render();
          close();
          toast('Dados de exemplo carregados');
        };
        $('#o-login', el).onclick = () => { close(); setTimeout(() => openAccountSheet('entrar'), 280); };
        $('#o-skip', el).onclick = () => {
          S().onboarded = true;
          save();
          close();
        };
      },
    });
  }


  // ======================================================
  // Conta e sincronização
  // ======================================================
  const SYNC_TXT = {
    ok: 'Tudo salvo na nuvem',
    enviando: 'Sincronizando...',
    pendente: 'Alterações esperando envio',
    offline: 'Sem conexão',
    erro: 'Problema na sincronização',
  };

  function syncBadge() {
    const st = A.sync ? A.sync.status : 'off';
    if (st === 'off') return '';
    return `<button class="sync-badge s-${st}" data-action="tab" data-tab="ajustes" aria-label="${SYNC_TXT[st]}" title="${SYNC_TXT[st]}">${icon('cloud')}<i></i></button>`;
  }

  function quandoTxt(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    const hoje = new Date().toDateString() === d.toDateString();
    return hoje ? 'hoje às ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
      : d.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
  }

  function syncRow() {
    if (!A.sync || !A.sync.ativo()) {
      const expirou = A.sync && A.sync.status === 'erro';
      return `
        <div class="card sync-card" id="sync-row">
          <div class="sync-head">
            <span class="ic" style="--c:var(--accent)">${icon('cloud')}</span>
            <div><b>${expirou ? 'Entre de novo' : 'Salvar na nuvem'}</b>
            <p>${expirou ? esc(A.sync.mensagem) : 'Conecte sua conta para guardar tudo no servidor e usar no celular e no computador sem perder nada.'}</p></div>
          </div>
          <button class="btn" data-action="account">${icon('cloud')} Entrar ou criar conta</button>
        </div>`;
    }
    const c = A.sync.config();
    const st = A.sync.status;
    const sub = st === 'ok' && c.ultimoSync ? `Última sincronização ${quandoTxt(c.ultimoSync)}` : (A.sync.mensagem || '');
    return `
      <div class="card sync-card" id="sync-row">
        <div class="sync-head">
          <span class="sync-badge big s-${st}">${icon('cloud')}<i></i></span>
          <div><b>${SYNC_TXT[st] || ''}</b><p>${esc(sub)}</p></div>
        </div>
        <div class="sync-meta"><span>${esc(c.email || '')}</span><span>Este aparelho: ${esc(A.sync.aparelho())}</span></div>
        <div class="btn-row two">
          <button class="btn ghost" data-action="sync-now">Sincronizar agora</button>
          <button class="btn ghost" data-action="logout">Sair da conta</button>
        </div>
      </div>`;
  }

  function updateSyncUI() {
    $$('.sync-badge:not(.big)').forEach((el) => { const h = syncBadge(); if (h) el.outerHTML = h; else el.remove(); });
    const row = $('#sync-row');
    if (row) row.outerHTML = syncRow();
    if (ui.tab === 'mes' && !$('.sync-badge') && A.sync.status !== 'off') render();
  }

  function openAccountSheet(modo = 'entrar') {
    const apiPadrao = window.FINANCEIRO_API_URL || (A.sync && A.sync.config().api) || ''; // o config.js sempre vence
    const body = `
      <div class="seg" data-amode>${segBtn('entrar', 'Entrar', modo)}${segBtn('cadastro', 'Criar conta', modo)}</div>
      <p class="ask-msg" style="margin-top:14px" data-amsg></p>
      <label class="field" ${window.FINANCEIRO_API_URL ? 'hidden' : ''}><span>Endereço da API</span><input class="input" id="a-api" type="url" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="https://financeiro-api.seu-usuario.workers.dev" value="${esc(apiPadrao)}"></label>
      <label class="field"><span>E-mail</span><input class="input" id="a-email" type="email" autocomplete="username" autocapitalize="off" spellcheck="false" enterkeyhint="next"></label>
      <label class="field"><span>Senha</span><input class="input" id="a-senha" type="password" autocomplete="current-password" minlength="8" enterkeyhint="go"></label>
      <label class="field" data-acad><span>Código de cadastro (o que você definiu no servidor)</span><input class="input" id="a-codigo" type="password" autocomplete="off" enterkeyhint="go"></label>
      <div class="hint" id="a-erro" hidden></div>
      <div class="btn-row"><button class="btn" id="a-go">Entrar</button></div>`;

    openSheet({
      title: 'Conta na nuvem',
      body,
      onMount: (el, close) => {
        let m = modo;
        const sync = () => {
          $$('[data-amode] button', el).forEach((b) => b.classList.toggle('on', b.dataset.v === m));
          $('[data-acad]', el).hidden = m !== 'cadastro';
          $('#a-senha', el).autocomplete = m === 'cadastro' ? 'new-password' : 'current-password';
          $('#a-go', el).textContent = m === 'cadastro' ? 'Criar conta' : 'Entrar';
          $('#a-senha', el).enterKeyHint = m === 'cadastro' ? 'next' : 'go';
          $('[data-amsg]', el).textContent = m === 'cadastro'
            ? 'Só funciona uma vez: a primeira conta criada fica sendo a única do servidor. Use uma senha de pelo menos 8 caracteres.'
            : 'Entre com o e-mail e a senha da sua conta. Os dados deste aparelho são comparados com os da nuvem.';
        };
        $('[data-amode]', el).addEventListener('click', (e) => {
          const b = e.target.closest('button[data-v]'); if (!b) return;
          m = b.dataset.v; sync();
        });
        sync();
        const erro = (msg) => { const h = $('#a-erro', el); h.hidden = !msg; h.textContent = msg || ''; };

        // Enter / "próximo" no teclado: e-mail -> senha -> código (no cadastro) -> enviar
        const ordem = () => ['#a-api', '#a-email', '#a-senha', '#a-codigo'].map((q) => $(q, el)).filter((x) => !x.closest('[hidden]'));
        el.addEventListener('keydown', (e) => {
          if (e.key !== 'Enter' || e.target.tagName !== 'INPUT') return;
          e.preventDefault();
          const campos = ordem();
          const i = campos.indexOf(e.target);
          if (i >= 0 && i < campos.length - 1) campos[i + 1].focus();
          else $('#a-go', el).click();
        });

        $('#a-go', el).onclick = async () => {
          const api = $('#a-api', el).value.trim();
          const email = $('#a-email', el).value.trim();
          const senha = $('#a-senha', el).value;
          if (!/^https?:\/\//.test(api)) { erro('Informe o endereço da API, começando com https://'); return; }
          if (!email || !senha) { erro('Preencha e-mail e senha'); return; }
          const btn = $('#a-go', el);
          btn.disabled = true; btn.textContent = 'Conectando...'; erro('');
          try {
            if (m === 'cadastro') await A.sync.cadastrar(api, email, senha, $('#a-codigo', el).value);
            else await A.sync.entrar(api, email, senha);
            close();
            render();
            toast(m === 'cadastro' ? 'Conta criada. Seus dados estão na nuvem.' : 'Conta conectada');
          } catch (e) {
            erro(e.offline ? 'Não consegui falar com a API. Confira o endereço e a internet.' : e.message);
            btn.disabled = false; sync();
          }
        };
      },
    });
  }

  // ======================================================
  // Backup
  // ======================================================
  async function exportBackup() {
    const st = S();
    st.settings.ultimoBackup = new Date().toISOString();
    save();
    const name = `financeiro-backup-${new Date().toISOString().slice(0, 10)}.json`;
    const blob = new Blob([JSON.stringify(st, null, 2)], { type: 'application/json' });
    try {
      const file = new File([blob], name, { type: 'application/json' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: 'Backup Financeiro' });
        toast('Backup pronto');
        render();
        return;
      }
    } catch (e) {
      if (e && e.name === 'AbortError') return;
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    toast('Backup salvo');
    render();
  }

  async function importBackup(file) {
    try {
      const data = JSON.parse(await file.text());
      const ok = await ask({
        title: 'Restaurar backup?',
        message: 'Os dados atuais deste aparelho serão substituídos pelos do arquivo.',
        options: [{ label: 'Restaurar', value: true, danger: true }],
      });
      if (!ok) return;
      A.store.replace(data);
      render();
      toast('Backup restaurado');
    } catch (e) {
      toast('Não consegui ler esse arquivo');
    }
  }

  // ======================================================
  // Navegação e eventos
  // ======================================================
  const views = { mes: viewMes, metas: viewMetas, proj: viewProj, ajustes: viewAjustes };

  // Redesenha a tela mantendo o foco no mesmo controle (importante para teclado e leitor de tela)
  function render() {
    const a = document.activeElement;
    let sel = null;
    if (a && a.dataset && a.dataset.action && $('#view').contains(a)) {
      const ctx = a.closest('[data-key],[data-card]');
      sel = `[data-action="${a.dataset.action}"]` +
        ['cat', 'mes', 'n', 'goal', 'card', 'v'].map((k) => (a.dataset[k] !== undefined ? `[data-${k}="${a.dataset[k]}"]` : '')).join('');
      if (ctx) sel = `[data-${ctx.dataset.key ? 'key' : 'card'}="${ctx.dataset.key || ctx.dataset.card}"] ` + sel;
    }
    $('#view').innerHTML = views[ui.tab]();
    if (sel) { const n = $(sel, $('#view')); if (n) n.focus({ preventScroll: true }); }
    $$('.tab[data-tab]').forEach((b) => {
      const on = b.dataset.tab === ui.tab;
      b.classList.toggle('active', on);
      if (on) b.setAttribute('aria-current', 'page');
      else b.removeAttribute('aria-current');
    });
  }

  function goTab(tab) {
    ui.tab = tab;
    render();
    window.scrollTo(0, 0);
  }

  function findItem(key) {
    return A.calc.itemsForMonth(S(), ui.mes).find((i) => i.key === key);
  }

  function onAction(el) {
    const a = el.dataset.action;
    const keyEl = el.closest('[data-key]');
    const key = keyEl && keyEl.dataset.key;
    switch (a) {
      case 'prev': ui.mes = A.addMonths(ui.mes, -1); render(); break;
      case 'next': ui.mes = A.addMonths(ui.mes, 1); render(); break;
      case 'today': ui.mes = A.monthKey(); render(); break;
      case 'catinfo': openSpendDetail(el.dataset.cat); break;
      case 'cats': openCategoriesSheet(); break;
      case 'paycard': toggleCard(el.closest('[data-card]').dataset.card); break;
      case 'card': openCardSheet(cardById(el.dataset.card)); break;
      case 'new-card': openCardSheet(null); break;
      case 'check': toggleCheck(key); break;
      case 'edit': { const it = findItem(key); if (it) openItemSheet(it); break; }
      case 'add': openItemSheet(null); break;
      case 'account': openAccountSheet(); break;
      case 'sync-now': A.sync.sincronizar().then(() => toast(A.sync.status === 'ok' ? 'Sincronizado' : SYNC_TXT[A.sync.status] || 'Pronto')); break;
      case 'logout': (async () => {
        const ok = await ask({ title: 'Sair da conta?', message: 'Os dados continuam neste aparelho e na nuvem. Este aparelho só deixa de sincronizar até você entrar de novo.', options: [{ label: 'Sair da conta', value: true, danger: true }] });
        if (!ok) return;
        await A.sync.sair(); render(); toast('Você saiu da conta');
      })(); break;
      case 'add-entrada': openItemSheet(null, 'entrada'); break;
      case 'add-extra': openItemSheet(null, 'entrada', 'renda-extra'); break;
      case 'tab': goTab(el.dataset.tab); break;
      case 'goal': openGoalSheet(goalById(el.dataset.goal)); break;
      case 'new-goal': openGoalSheet(null); break;
      case 'projn': ui.projN = Number(el.dataset.n); render(); break;
      case 'goto': ui.mes = el.dataset.mes; goTab('mes'); break;
      case 'backup': exportBackup(); break;
      case 'import': $('#import-file').click(); break;
      case 'sample': (async () => {
        if (A.store.hasData()) {
          const ok = await ask({ title: 'Carregar exemplo?', message: 'Seus dados atuais serão substituídos. Faça um backup antes se quiser mantê-los.', options: [{ label: 'Substituir pelos dados de exemplo', value: true, danger: true }] });
          if (!ok) return;
        }
        A.store.state = A.sampleState(); save(); ui.mes = A.monthKey(); goTab('mes'); toast('Dados de exemplo carregados');
      })(); break;
      case 'wipe': (async () => {
        const ok = await ask({ title: 'Apagar tudo?', message: A.sync && A.sync.ativo() ? 'Todos os lançamentos e metas serão apagados deste aparelho e também da nuvem.' : 'Todos os lançamentos e metas deste aparelho serão apagados.', options: [{ label: 'Apagar todos os dados', value: true, danger: true }] });
        if (!ok) return;
        A.store.reset(); ui.mes = A.monthKey(); goTab('mes'); openOnboarding();
      })(); break;
    }
  }

  function bind() {
    const view = $('#view');
    view.addEventListener('click', (e) => {
      const el = e.target.closest('[data-action]');
      if (el) onAction(el);
    });
    view.addEventListener('change', (e) => {
      if (e.target.id === 'set-nome') {
        S().settings.nome = e.target.value.trim();
        save();
        toast('Nome salvo');
      }
      if (e.target.id === 'import-file' && e.target.files[0]) {
        importBackup(e.target.files[0]);
        e.target.value = '';
      }
    });

    // Campos de dinheiro: digita só números e os centavos se ajustam sozinhos (como no Pix)
    document.addEventListener('input', (e) => { if (e.target.matches('[data-money]')) A.maskMoney(e.target); });
    document.addEventListener('focusin', (e) => {
      const t = e.target;
      if (t.matches && t.matches('[data-money]')) requestAnimationFrame(() => { const n = t.value.length; t.setSelectionRange(n, n); });
    });

    $$('.tab[data-tab]').forEach((b) => (b.onclick = () => goTab(b.dataset.tab)));
    $('#fab').onclick = () => openItemSheet(null, ui.tab === 'metas' ? 'aporte' : 'gasto');

    // Deslizar para os lados troca o mês
    let sx = 0, sy = 0, ok = false;
    view.addEventListener('touchstart', (e) => {
      ok = ui.tab === 'mes' && !e.target.closest('.hscroll');
      sx = e.touches[0].clientX;
      sy = e.touches[0].clientY;
    }, { passive: true });
    view.addEventListener('touchend', (e) => {
      if (!ok) return;
      const dx = e.changedTouches[0].clientX - sx;
      const dy = e.changedTouches[0].clientY - sy;
      if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.5) {
        ui.mes = A.addMonths(ui.mes, dx < 0 ? 1 : -1);
        render();
      }
    }, { passive: true });
  }

  // Quando o teclado do iPhone abre, a área visível encolhe. Os painéis passam a ocupar
  // só essa área, e o campo em foco rola para o meio dela.
  function acompanharTeclado() {
    const vv = window.visualViewport;
    const raiz = document.documentElement;
    if (vv) {
      const ajustar = () => {
        raiz.style.setProperty('--vv-top', vv.offsetTop + 'px');
        raiz.style.setProperty('--vv-h', vv.height + 'px');
        raiz.classList.toggle('kb-open', window.innerHeight - vv.height > 120);
      };
      vv.addEventListener('resize', ajustar);
      vv.addEventListener('scroll', ajustar);
      ajustar();
    }
    document.addEventListener('focusin', (e) => {
      const t = e.target;
      if (!t.matches || !t.matches('.sheet input, .sheet select')) return;
      setTimeout(() => t.scrollIntoView({ block: 'center', behavior: 'smooth' }), 350);
    });
  }

  function init() {
    A.store.load();
    A.ask = ask;
    A.onSyncStatus = updateSyncUI;
    A.onRemoteApplied = () => {
      render();
      $$('#sheet-root .sheet-wrap').length || toast('Dados atualizados da nuvem');
    };
    bind();
    acompanharTeclado();
    render();
    if (!S().onboarded && !(A.sync && A.sync.ativo())) openOnboarding();
    A.sync.iniciar();

    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    }
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  }

  init();
})(window.App);
