// Sincronização com a API: o app continua salvando no aparelho primeiro
// e envia uma cópia para a nuvem logo depois. Sem internet, a cópia fica pendente
// e é enviada quando a conexão volta.
(function (A) {
  'use strict';

  const KEY = 'financeiro:sync';
  const ESPERA_MS = 1200; // junta várias alterações seguidas num envio só

  let cfg = carregar();
  let timer = null;
  let emAndamento = null;

  function carregar() {
    try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; }
  }
  function guardar() {
    try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch (e) { /* sem espaço */ }
  }

  function nomeAparelho() {
    const ua = navigator.userAgent;
    if (/iPhone/.test(ua)) return 'iPhone';
    if (/iPad/.test(ua)) return 'iPad';
    if (/Android/.test(ua)) return 'Android';
    if (/Windows/.test(ua)) return 'Computador Windows';
    if (/Macintosh/.test(ua)) return 'Mac';
    return 'Navegador';
  }

  // status: 'off' | 'ok' | 'pendente' | 'enviando' | 'offline' | 'erro'
  function setStatus(status, msg) {
    A.sync.status = status;
    A.sync.mensagem = msg || '';
    if (A.onSyncStatus) A.onSyncStatus();
  }

  async function chamar(caminho, opcoes = {}) {
    const base = (cfg.api || '').replace(/\/+$/, '');
    if (!base) throw new Error('Endereço da API não configurado');
    const headers = { 'content-type': 'application/json' };
    if (cfg.token) headers.Authorization = 'Bearer ' + cfg.token;
    let res;
    try {
      res = await fetch(base + caminho, { ...opcoes, headers: { ...headers, ...(opcoes.headers || {}) } });
    } catch (e) {
      const err = new Error('Sem conexão com a API');
      err.offline = true;
      throw err;
    }
    let corpo = null;
    try { corpo = await res.json(); } catch (e) { /* resposta sem JSON */ }
    if (res.status === 409) { const err = new Error('conflito'); err.conflito = corpo; throw err; }
    if (res.status === 401 && cfg.token) {
      cfg.token = null; guardar();
      const err = new Error((corpo && corpo.erro) || 'Sessão expirada. Entre de novo.'); err.sessao = true; throw err;
    }
    if (!res.ok) throw new Error((corpo && corpo.erro) || `Erro ${res.status}`);
    return corpo;
  }

  function dadosLocais() {
    return A.store.state;
  }

  function aplicarRemoto(r) {
    A.store.applyRemote(r.dados);
    cfg.versao = r.versao;
    cfg.pendente = false;
    cfg.ultimoSync = new Date().toISOString();
    guardar();
    if (A.onRemoteApplied) A.onRemoteApplied();
  }

  async function enviar() {
    const r = await chamar('/estado', {
      method: 'PUT',
      body: JSON.stringify({ versao_base: cfg.versao || 0, dados: dadosLocais() }),
    });
    cfg.versao = r.versao;
    cfg.pendente = false;
    cfg.ultimoSync = r.atualizado_em;
    guardar();
  }

  // Duas versões diferentes: o usuário escolhe qual fica
  async function resolverConflito(remoto) {
    const quando = remoto.atualizado_em ? new Date(remoto.atualizado_em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '';
    const escolha = A.ask ? await A.ask({
      title: 'Duas versões diferentes',
      message: `A nuvem tem alterações feitas ${remoto.aparelho ? 'no ' + remoto.aparelho : 'em outro aparelho'}${quando ? ' em ' + quando : ''}, e este aparelho também tem alterações que ainda não foram enviadas. Qual versão você quer manter? A outra será substituída.`,
      options: [
        { label: 'Manter a da nuvem', value: 'nuvem' },
        { label: 'Manter a deste aparelho', value: 'local' },
      ],
    }) : 'nuvem';
    if (escolha === 'nuvem') { aplicarRemoto(remoto); return; }
    if (escolha === 'local') { cfg.versao = remoto.versao; guardar(); await enviar(); return; }
    // Sem escolha: deixa pendente e pergunta de novo na próxima sincronização
    cfg.pendente = true; guardar();
  }

  async function sincronizar() {
    if (!A.sync.ativo()) { setStatus('off'); return; }
    if (emAndamento) return emAndamento;
    emAndamento = (async () => {
      setStatus('enviando');
      try {
        const r = await chamar('/estado');
        const versaoLocal = cfg.versao || 0;
        if (r.versao === 0 && r.dados == null) {
          await enviar();                                   // nuvem vazia: envia o que tem aqui
        } else if (r.versao > versaoLocal) {
          if (cfg.pendente) await resolverConflito(r);       // os dois mudaram
          else aplicarRemoto(r);                            // só a nuvem mudou
        } else if (cfg.pendente) {
          try { await enviar(); } catch (e) { if (e.conflito) await resolverConflito(e.conflito); else throw e; }
        }
        cfg.ultimoSync = cfg.ultimoSync || new Date().toISOString();
        guardar();
        setStatus(cfg.pendente ? 'pendente' : 'ok');
      } catch (e) {
        if (e.offline) setStatus('offline', 'Sem conexão. As alterações ficam guardadas aqui e sobem quando a internet voltar.');
        else setStatus('erro', e.message);
      } finally {
        emAndamento = null;
      }
    })();
    return emAndamento;
  }

  // Login: decide o que fazer quando este aparelho e a nuvem já têm dados
  async function primeiraSincronizacao() {
    const r = await chamar('/estado');
    if (r.versao === 0) { await enviar(); return; }
    const temLocal = A.store.hasData();
    if (!temLocal) { aplicarRemoto(r); return; }
    const iguais = JSON.stringify(r.dados) === JSON.stringify(dadosLocais());
    if (iguais) { cfg.versao = r.versao; cfg.pendente = false; guardar(); return; }
    cfg.versao = 0; cfg.pendente = true; guardar();
    await resolverConflito(r);
  }

  async function autenticar(caminho, api, corpo) {
    cfg = { api: api.trim().replace(/\/+$/, ''), versao: 0, pendente: false };
    const r = await chamar(caminho, { method: 'POST', body: JSON.stringify({ ...corpo, aparelho: nomeAparelho() }) });
    cfg.token = r.token;
    cfg.email = r.email;
    guardar();
    setStatus('enviando');
    try {
      await primeiraSincronizacao();
      setStatus(cfg.pendente ? 'pendente' : 'ok');
    } catch (e) {
      setStatus(e.offline ? 'offline' : 'erro', e.message);
    }
    return r;
  }

  A.sync = {
    status: 'off',
    mensagem: '',
    config: () => cfg,
    ativo: () => !!(cfg.api && cfg.token),
    aparelho: nomeAparelho,

    entrar: (api, email, senha) => autenticar('/auth/entrar', api, { email, senha }),
    cadastrar: (api, email, senha, codigo) => autenticar('/auth/cadastro', api, { email, senha, codigo }),

    async sair() {
      try { await chamar('/auth/sair', { method: 'POST' }); } catch (e) { /* sai mesmo offline */ }
      cfg = { api: cfg.api };
      guardar();
      setStatus('off');
    },

    // Chamado sempre que o app salva algo no aparelho
    marcarAlterado() {
      if (!A.sync.ativo()) return;
      cfg.pendente = true;
      guardar();
      setStatus('pendente');
      clearTimeout(timer);
      timer = setTimeout(sincronizar, ESPERA_MS);
    },

    sincronizar,

    iniciar() {
      window.addEventListener('online', () => sincronizar());
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') sincronizar(); });
      if (!A.sync.ativo()) {
        const expirou = !!(cfg.email && !cfg.token);
        setStatus(expirou ? 'erro' : 'off', expirou ? 'Sessão expirada. Entre de novo.' : '');
        return;
      }
      setStatus(cfg.pendente ? 'pendente' : 'ok');
      sincronizar();
    },
  };
})(window.App);
