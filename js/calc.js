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
        recorrente: true, ajustado: x.ajustado,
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
        recorrente: false, feito: done.has('t:' + t.id),
      });
    }
    return out;
  }

  function summary(st, m) {
    const items = itemsForMonth(st, m);
    let entradas = 0, gastos = 0, guardado = 0, cartao = 0, fixos = 0;
    for (const i of items) {
      if (i.tipo === 'entrada') entradas += i.valor;
      else if (i.tipo === 'gasto') {
        gastos += i.valor;
        if (i.recorrente) fixos += i.valor;
        if (i.pagamento === 'cartao') cartao += i.valor;
      } else if (i.tipo === 'aporte') guardado += i.valor;
    }
    const r2 = (v) => Math.round(v * 100) / 100;
    return {
      items,
      entradas: r2(entradas), gastos: r2(gastos), guardado: r2(guardado), cartao: r2(cartao),
      fixos: r2(fixos), avulsos: r2(gastos - fixos),
      livre: r2(entradas - gastos - guardado),
    };
  }

  function byCategory(items) {
    const map = new Map();
    for (const i of items) if (i.tipo === 'gasto') map.set(i.categoriaId, (map.get(i.categoriaId) || 0) + i.valor);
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

  A.calc = { resolve, itemsForMonth, summary, byCategory, aportesDaMeta, aporteRecorrente, goalSaldo, goalPlanejado, goalForecast };
})(window.App);
