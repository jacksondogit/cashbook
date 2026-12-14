// Cálculos: o que existe em cada mês, totais, metas e projeção.
(function (A) {
  'use strict';

  // Um lançamento recorrente vale no mês? Devolve os dados daquele mês (com ajustes) ou null.
  function resolve(r, m) {
    if (m < r.inicio || (r.fim && m > r.fim)) return null;
    const o = r.overrides && r.overrides[m];
    if (o && o.skip) return null;
    return { d: o ? Object.assign({}, r, o) : r, ajustado: !!o };
  }

  function itemsForMonth(st, m) {
    const done = new Set(st.checks[m] || []);
    const out = [];

    for (const r of st.recurring) {
      const x = resolve(r, m);
      if (!x) continue;
      const d = x.d;
      const it = {
        key: 'r:' + r.id, source: 'r', ref: r,
        tipo: d.tipo, descricao: d.descricao, valor: Number(d.valor) || 0,
        categoriaId: d.categoriaId, metaId: d.metaId, pagamento: d.pagamento, cartaoId: d.cartaoId || null,
        recorrente: true, ajustado: x.ajustado, mes: m, dia: Number(d.dia) || null, naFatura: !!d.naFatura,
      };
      if (r.parcelas) {
        it.parcela = (r.parcelaInicial || 1) + A.monthsBetween(r.inicio, m);
        it.parcelas = r.parcelas;
      }
      it.feito = done.has(it.key);
      out.push(it);
    }

    for (const t of st.transactions) {
      if (t.mes !== m) continue;
      out.push({
        key: 't:' + t.id, source: 't', ref: t,
        tipo: t.tipo, descricao: t.descricao, valor: Number(t.valor) || 0,
        categoriaId: t.categoriaId, metaId: t.metaId, pagamento: t.pagamento, cartaoId: t.cartaoId || null,
        recorrente: false, feito: done.has('t:' + t.id), mes: m, dia: Number(t.dia) || null, naFatura: !!t.naFatura,
      });
    }
    return out;
  }

  // ---------- Faturas do cartão ----------
  // Compra no cartão lançada pela data: o app calcula em qual fatura ela cai (pelo fechamento).
  // Compra lançada pela aba Fatura (naFatura): o mês do lançamento já é o mês da fatura.
  // Parcelas seguem nas faturas seguintes. Cada fatura sai do saldo no mês em que vence.
  const SEM_CARTAO = { id: '_', nome: 'Cartão de crédito', fecha: 3, venc: 10, cor: '#7A6A56', semCadastro: true };

  function cardOf(st, id) {
    return st.cards.find((c) => c.id === id) || SEM_CARTAO;
  }

  // Mês de vencimento da fatura que recebe uma compra feita no mês "mes", no dia "dia".
  // Sem o dia, supõe o meio do mês.
  function dueMonth(card, mes, dia) {
    const d = dia || 15;
    const f = Math.min(card.fecha, A.daysInMonth(mes));
    const fechaEm = d <= f ? mes : A.addMonths(mes, 1);
    return card.venc > card.fecha ? fechaEm : A.addMonths(fechaEm, 1);
  }

  // Datas de fechamento e vencimento da fatura que vence no mês m
  function billDates(card, m) {
    const fm = card.venc > card.fecha ? m : A.addMonths(m, -1);
    const dia = (k, n) => new Date(Number(k.slice(0, 4)), Number(k.slice(5)) - 1, Math.min(n, A.daysInMonth(k)));
    return { fecha: dia(fm, card.fecha), venc: dia(m, card.venc) };
  }

  function faturaInfo(st, cid, m) {
    return (st.faturas[cid] && st.faturas[cid][m]) || {};
  }

  // Todas as faturas que vencem no mês m, uma por cartão
  function billsDue(st, m) {
    const map = new Map();
    const get = (card) => {
      if (!map.has(card.id)) map.set(card.id, { card, cid: card.id, m, items: [] });
      return map.get(card.id);
    };
    for (let k = -2; k <= 0; k++) {
      const pm = A.addMonths(m, k);
      for (const i of itemsForMonth(st, pm)) {
        if (i.tipo !== 'gasto' || i.pagamento !== 'cartao') continue;
        const card = cardOf(st, i.cartaoId);
        const venc = i.naFatura ? pm : dueMonth(card, pm, i.dia);
        if (venc === m) get(card).items.push(i);
      }
    }
    for (const cid of Object.keys(st.faturas || {})) {
      const f = st.faturas[cid][m];
      if (f && f.valor != null && (cid === '_' || st.cards.some((c) => c.id === cid))) get(cardOf(st, cid));
    }
    const r2 = (v) => Math.round(v * 100) / 100;
    return [...map.values()].map((b) => {
      const f = faturaInfo(st, b.cid, m);
      const lancado = r2(b.items.reduce((a, i) => a + i.valor, 0));
      const informado = f.valor != null ? Number(f.valor) : null;
      const total = informado != null ? informado : lancado;
      return { ...b, lancado, informado, total, outros: r2(total - lancado), paga: !!f.paga, ...billDates(b.card, m) };
    }).sort((a, b) => b.total - a.total);
  }

  // Estado da fatura: aberta, fechada, vencida ou paga
  function billStatus(b, hoje = new Date()) {
    if (b.paga) return 'paga';
    if (b.card.semCadastro) return b.m < A.monthKey(hoje) ? 'vencida' : 'aberta';
    const h = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());
    if (h > b.venc) return 'vencida';
    if (h > b.fecha) return 'fechada';
    return 'aberta';
  }

  function summary(st, m) {
    const items = itemsForMonth(st, m);
    const bills = billsDue(st, m);
    let entradas = 0, contas = 0, guardado = 0, fixos = 0;
    const saidas = []; // tudo que sai do bolso no mês, para os gráficos por categoria
    for (const i of items) {
      if (i.tipo === 'entrada') entradas += i.valor;
      else if (i.tipo === 'aporte') guardado += i.valor;
      else if (i.pagamento !== 'cartao') {
        contas += i.valor;
        if (i.recorrente) fixos += i.valor;
        saidas.push(i);
      }
    }
    let cartao = 0;
    for (const b of bills) {
      cartao += b.total;
      for (const i of b.items) { saidas.push(i); if (i.recorrente) fixos += i.valor; }
      if (b.outros > 0) {
        saidas.push({
          key: 'f:' + b.cid, sintetico: true, tipo: 'gasto', categoriaId: 'cartao', valor: b.outros,
          descricao: 'Outros lançamentos da fatura', pagamento: 'cartao', cartaoId: b.cid, mes: m,
        });
      }
    }
    const r2 = (v) => Math.round(v * 100) / 100;
    const gastos = contas + cartao;
    fixos = Math.min(fixos, gastos);
    return {
      items, bills, saidas,
      entradas: r2(entradas), gastos: r2(gastos), contas: r2(contas), guardado: r2(guardado), cartao: r2(cartao),
      fixos: r2(fixos), avulsos: r2(gastos - fixos),
      livre: r2(entradas - gastos - guardado),
    };
  }

  function byCategory(items) {
    const map = new Map();
    for (const i of items) if (i.tipo === 'gasto' && i.valor > 0) map.set(i.categoriaId, (map.get(i.categoriaId) || 0) + i.valor);
    return [...map].map(([id, total]) => ({ id, total })).sort((a, b) => b.total - a.total);
  }

  // Quanto vai para uma meta em um mês (soFeitos = só o que foi marcado como feito)
  function aportesDaMeta(st, gid, m, soFeitos) {
    const done = soFeitos ? new Set(st.checks[m] || []) : null;
    let t = 0;
    for (const r of st.recurring) {
      if (r.tipo !== 'aporte') continue;
      const x = resolve(r, m);
      if (!x || x.d.metaId !== gid) continue;
      if (done && !done.has('r:' + r.id)) continue;
      t += Number(x.d.valor) || 0;
    }
    for (const tx of st.transactions) {
      if (tx.tipo !== 'aporte' || tx.mes !== m || tx.metaId !== gid) continue;
      if (done && !done.has('t:' + tx.id)) continue;
      t += Number(tx.valor) || 0;
    }
    return t;
  }

  // Aporte mensal recorrente de uma meta no mês (sem contar lançamentos avulsos)
  function aporteRecorrente(st, gid, m) {
    return st.recurring
      .filter((r) => r.tipo === 'aporte')
      .map((r) => ({ r, x: resolve(r, m) }))
      .filter((o) => o.x && o.x.d.metaId === gid);
  }

  // Saldo atual da meta: meses passados contam inteiros, o mês atual só o que foi marcado como feito
  function goalSaldo(st, g) {
    const cur = A.monthKey();
    let s = Number(g.saldoInicial) || 0;
    let k = g.inicio;
    for (let i = 0; k < cur && i < 600; i++) {
      s += aportesDaMeta(st, g.id, k, false);
      k = A.addMonths(k, 1);
    }
    if (g.inicio <= cur) s += aportesDaMeta(st, g.id, cur, true);
    return s;
  }

  // Saldo previsto da meta ao fim do mês "ate", contando tudo que está planejado
  function goalPlanejado(st, g, ate) {
    let s = Number(g.saldoInicial) || 0;
    let k = g.inicio;
    for (let i = 0; k <= ate && i < 1200; i++) {
      s += aportesDaMeta(st, g.id, k, false);
      k = A.addMonths(k, 1);
    }
    return s;
  }

  // Em que mês a meta é atingida mantendo o plano atual
  function goalForecast(st, g) {
    if (goalSaldo(st, g) >= g.alvo) return { status: 'done' };
    const cur = A.monthKey();
    let s = Number(g.saldoInicial) || 0;
    let k = g.inicio;
    for (let i = 0; i < 600; i++) {
      s += aportesDaMeta(st, g.id, k, false);
      if (k >= cur && s >= g.alvo) return { status: 'month', mes: k };
      k = A.addMonths(k, 1);
    }
    return { status: 'never' };
  }

  A.calc = { resolve, itemsForMonth, summary, billsDue, billStatus, billDates, dueMonth, cardOf, SEM_CARTAO, byCategory, aportesDaMeta, aporteRecorrente, goalSaldo, goalPlanejado, goalForecast };
})(window.App);
