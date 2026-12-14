// Armazenamento: guarda tudo no próprio aparelho (localStorage).
(function (A) {
  'use strict';

  const KEY = 'financeiro:v1';

  // tipo: 'entrada' ou 'gasto' (na tela aparece como "saída"). Cada categoria tem ícone e cor próprios.
  A.DEFAULT_CATEGORIES = [
    { id: 'salario', nome: 'Salário', icone: 'briefcase', cor: '#78B060', tipo: 'entrada' },
    { id: 'renda-extra', nome: 'Freelas e renda extra', icone: 'zap', cor: '#8A9A3A', tipo: 'entrada' },
    { id: 'reembolso', nome: 'Reembolso e presentes', icone: 'gift', cor: '#B88A2E', tipo: 'entrada' },

    { id: 'cartao', nome: 'Fatura do cartão', icone: 'card', cor: '#8B78D6', tipo: 'gasto' },
    { id: 'casa', nome: 'Casa e contas', icone: 'home', cor: '#3F8CC8', tipo: 'gasto' },
    { id: 'alimentacao', nome: 'Alimentação e delivery', icone: 'cart', cor: '#1FA08E', tipo: 'gasto' },
    { id: 'transporte', nome: 'Transporte', icone: 'car', cor: '#B88A2E', tipo: 'gasto' },
    { id: 'academia', nome: 'Academia', icone: 'dumbbell', cor: '#C8743A', tipo: 'gasto' },
    { id: 'cuidados', nome: 'Cabelo e cuidados', icone: 'scissors', cor: '#C4566E', tipo: 'gasto' },
    { id: 'saude', nome: 'Saúde', icone: 'heart', cor: '#78B060', tipo: 'gasto' },
    { id: 'cursos', nome: 'Cursos e estudos', icone: 'book', cor: '#8A9A3A', tipo: 'gasto' },
    { id: 'assinaturas', nome: 'Assinaturas e apps', icone: 'cloud', cor: '#2AA0C0', tipo: 'gasto' },
    { id: 'lazer', nome: 'Lazer e viagens', icone: 'plane', cor: '#B0508E', tipo: 'gasto' },
    { id: 'vestuario', nome: 'Roupas e calçados', icone: 'shirt', cor: '#9A7B5C', tipo: 'gasto' },
    { id: 'compras', nome: 'Compras e presentes', icone: 'bag', cor: '#B5523E', tipo: 'gasto' },
    { id: 'outros', nome: 'Outros', icone: 'dots', cor: '#7A6A56', tipo: 'gasto' },
  ];

  // Categorias das versões anteriores que foram unidas a outras
  const LEGACY = { mercado: 'alimentacao', streaming: 'assinaturas', celular: 'casa', viagem: 'lazer', presentes: 'compras' };

  // Sem o dia do fechamento informado, supõe 7 dias antes do vencimento
  A.fechaPadrao = (venc) => ((Number(venc) || 10) - 8 + 31) % 31 + 1;

  const clone = (o) => JSON.parse(JSON.stringify(o));

  function empty() {
    return {
      version: 1,
      onboarded: false,
      settings: { nome: '', ultimoBackup: null },
      categories: clone(A.DEFAULT_CATEGORIES),
      recurring: [],    // lançamentos que se repetem (fixos e parcelados)
      transactions: [], // lançamentos de um mês só
      goals: [],        // metas (reserva, viagem, compras...)
      cards: [],        // cartões de crédito { id, nome, fecha (dia), venc (dia), cor }
      faturas: {},      // { idDoCartão: { "2027-01": { valor (informado pelo banco), paga } } }
      checks: {},       // { "2026-12": ["r:id", "t:id"] } = marcado como pago/recebido
      removedCategories: [], // categorias padrão que o usuário apagou
    };
  }

  // Junta as categorias salvas com as padrão: padrões ganham ícone/grupo atuais,
  // categorias novas do app aparecem sozinhas, e as que o usuário apagou não voltam.
  function mergeCategories(s) {
    const saved = Array.isArray(s.categories) ? s.categories.filter((c) => c && c.id) : [];
    const removed = new Set(s.removedCategories || []);
    const out = saved.map((c) => {
      const d = A.DEFAULT_CATEGORIES.find((x) => x.id === c.id);
      if (d && !c.editada) return { ...c, nome: d.nome, cor: d.cor, icone: d.icone, tipo: d.tipo };
      return c;
    }).filter((c) => !(LEGACY[c.id] && !c.editada));
    for (const d of A.DEFAULT_CATEGORIES) {
      if (!removed.has(d.id) && !out.some((c) => c.id === d.id)) out.push(clone(d));
    }
    return out;
  }

  function remapLegacy(s) {
    const fix = (o) => { if (o && LEGACY[o.categoriaId]) o.categoriaId = LEGACY[o.categoriaId]; };
    (s.transactions || []).forEach(fix);
    (s.recurring || []).forEach((r) => { fix(r); Object.values(r.overrides || {}).forEach(fix); });
  }

  function migrate(s) {
    remapLegacy(s);
    const base = empty();
    return {
      ...base,
      ...s,
      settings: { ...base.settings, ...(s.settings || {}) },
      categories: mergeCategories(s),
      removedCategories: Array.isArray(s.removedCategories) ? s.removedCategories : [],
      recurring: Array.isArray(s.recurring) ? s.recurring.filter((r) => r && r.id && /^\d{4}-\d{2}$/.test(r.inicio)) : [],
      transactions: Array.isArray(s.transactions) ? s.transactions.filter((t) => t && t.id && /^\d{4}-\d{2}$/.test(t.mes)) : [],
      goals: Array.isArray(s.goals) ? s.goals.filter((g) => g && g.id && Number(g.alvo) > 0) : [],
      cards: Array.isArray(s.cards) ? s.cards.filter((c) => c && c.id).map((c) => ({ ...c, fecha: Number(c.fecha) || A.fechaPadrao(c.venc) })) : [],
      faturas: s.faturas && typeof s.faturas === 'object' ? s.faturas : {},
      checks: s.checks && typeof s.checks === 'object' ? s.checks : {},
    };
  }

  A.store = {
    state: null,
    load() {
      try {
        const raw = localStorage.getItem(KEY);
        this.state = raw ? migrate(JSON.parse(raw)) : empty();
      } catch (e) {
        this.state = empty();
      }
      return this.state;
    },
    save() {
      try {
        localStorage.setItem(KEY, JSON.stringify(this.state));
      } catch (e) {
        alert('Não foi possível salvar os dados neste aparelho.');
        return;
      }
      if (A.sync) A.sync.marcarAlterado(); // envia para a nuvem, se a conta estiver conectada
    },
    // Recebe os dados que vieram da nuvem (sem marcar como alteração local)
    applyRemote(data) {
      this.state = migrate(data || {});
      try { localStorage.setItem(KEY, JSON.stringify(this.state)); } catch (e) { /* sem espaço */ }
    },
    reset() {
      this.state = empty();
      this.save();
    },
    replace(data) {
      if (!data || !Array.isArray(data.recurring) || !Array.isArray(data.transactions)) {
        throw new Error('Arquivo de backup inválido');
      }
      this.state = migrate(data);
      this.state.onboarded = true;
      this.save();
    },
    hasData() {
      const s = this.state;
      return s.recurring.length + s.transactions.length + s.goals.length > 0;
    },
    empty,
  };

  // Dados fictícios para explorar o app
  A.sampleState = function () {
    const s = empty();
    const m = A.monthKey();
    s.onboarded = true;

    const reserva = { id: A.uid(), nome: 'Reserva de emergência', icone: 'shield', cor: '#3F8CC8', alvo: 10000, saldoInicial: 3200, inicio: m, prazo: null };
    const viagem = { id: A.uid(), nome: 'Viagem de férias', icone: 'plane', cor: '#1FA08E', alvo: 3000, saldoInicial: 400, inicio: m, prazo: A.addMonths(m, 9) };
    const fone = { id: A.uid(), nome: 'Fone novo', icone: 'bag', cor: '#8B78D6', alvo: 900, saldoInicial: 150, inicio: m, prazo: null };
    s.goals = [reserva, viagem, fone];
    const nu = { id: A.uid(), nome: 'Cartão roxo', fecha: 30, venc: 6, cor: '#8B78D6' };
    const az = { id: A.uid(), nome: 'Cartão azul', fecha: 15, venc: 22, cor: '#C8743A' };
    s.cards = [nu, az];

    const r = (tipo, descricao, valor, categoriaId, extra = {}) => ({
      id: A.uid(), tipo, descricao, valor, categoriaId, metaId: null, pagamento: 'conta', inicio: m, fim: null, overrides: {}, ...extra,
    });

    s.recurring = [
      r('entrada', 'Salário', 2800, 'salario'),
      r('gasto', 'Academia', 110, 'academia', { pagamento: 'cartao', cartaoId: nu.id }),
      r('gasto', 'Armazenamento na nuvem', 15, 'assinaturas', { pagamento: 'cartao', cartaoId: nu.id }),
      r('gasto', 'Curso online', 59.9, 'cursos', { pagamento: 'cartao', cartaoId: az.id }),
      r('gasto', 'Plano de celular', 45, 'casa'),
      r('gasto', 'Uber e 99', 150, 'transporte', { pagamento: 'cartao', cartaoId: nu.id }),
      r('gasto', 'Streaming', 39.9, 'assinaturas', { pagamento: 'cartao', cartaoId: nu.id }),
      r('gasto', 'Mercado do mês', 220, 'alimentacao'),
      r('gasto', 'Corte de cabelo', 35, 'cuidados'),
      r('gasto', 'Jaqueta', 64.9, 'vestuario', { pagamento: 'cartao', cartaoId: nu.id, parcelas: 6, fim: A.addMonths(m, 5), dia: 3 }),
      r('gasto', 'Tênis de corrida', 79.9, 'vestuario', { pagamento: 'cartao', cartaoId: az.id, parcelas: 5, fim: A.addMonths(m, 4) }),
      r('aporte', 'Reserva de emergência', 600, null, { metaId: reserva.id }),
      r('aporte', 'Viagem de férias', 260, null, { metaId: viagem.id }),
      r('aporte', 'Fone novo', 100, null, { metaId: fone.id }),
    ];

    s.transactions = [
      { id: A.uid(), mes: m, tipo: 'entrada', descricao: 'Freela de design', valor: 450, categoriaId: 'renda-extra', metaId: null, pagamento: 'conta' },
      { id: A.uid(), mes: m, tipo: 'gasto', descricao: 'Presente de aniversário', valor: 90, categoriaId: 'compras', metaId: null, pagamento: 'cartao', cartaoId: nu.id, dia: 8 },
      { id: A.uid(), mes: m, tipo: 'gasto', descricao: 'iFood', valor: 47.8, categoriaId: 'alimentacao', metaId: null, pagamento: 'cartao', cartaoId: nu.id, dia: 12 },
      { id: A.uid(), mes: m, tipo: 'gasto', descricao: 'Lanche com amigos', valor: 64, categoriaId: 'alimentacao', metaId: null, pagamento: 'conta' },
    ];

    const passado = [
      [-1, 'Jantar fora', 120, 'alimentacao'], [-1, 'Roupa', 180, 'vestuario'], [-2, 'Show', 150, 'lazer'],
      [-3, 'Farmácia', 70, 'saude'], [-3, 'Presente', 85, 'compras'], [-4, 'Passeio', 210, 'lazer'], [-5, 'Lanche', 45, 'alimentacao'], [-2, 'Mercado extra', 80, 'alimentacao'], [-1, 'Uber extra', 60, 'transporte'],
    ];
    s.recurring.forEach((x) => { if (!x.parcelas) x.inicio = A.addMonths(m, -5); });
    s.goals.forEach((g) => { g.inicio = A.addMonths(m, -5); g.saldoInicial = Math.max(0, g.saldoInicial - 5 * ({ 'Reserva de emergência': 600, 'Viagem de férias': 260, 'Fone novo': 100 }[g.nome] || 0)); });
    passado.forEach(([d, descricao, valor, categoriaId]) => s.transactions.push({ id: A.uid(), mes: A.addMonths(m, d), tipo: 'gasto', descricao, valor, categoriaId, metaId: null, pagamento: 'conta' }));

    s.checks[m] = ['r:' + s.recurring[0].id, 'r:' + s.recurring[4].id];
    // Valores que o banco já mostra para as próximas faturas do cartão roxo
    s.faturas[nu.id] = { [m]: { paga: true }, [A.addMonths(m, 1)]: { valor: 612.4 }, [A.addMonths(m, 2)]: { valor: 455.1 } };
    return s;
  };
})(window.App);
