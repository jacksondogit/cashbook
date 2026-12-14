// API do Financeiro: guarda o estado do app no banco D1 e sincroniza entre aparelhos.
// Roda na Cloudflare Workers. Rotas:
//   GET  /saude            -> verifica se a API está no ar
//   POST /auth/cadastro    -> cria a conta (só uma vez, exige o código de cadastro)
//   POST /auth/entrar      -> faz login e devolve um token
//   POST /auth/sair        -> encerra a sessão deste aparelho
//   GET  /estado           -> baixa o estado salvo
//   PUT  /estado           -> envia o estado (com controle de versão)

const ITERACOES = 50000;           // custo do hash da senha (cabe no limite de CPU do plano grátis)
const SESSAO_DIAS = 180;           // quanto tempo um aparelho fica logado
const MAX_FALHAS = 5;              // tentativas erradas antes de bloquear
const BLOQUEIO_MIN = 15;           // minutos de bloqueio
const MAX_ESTADO = 2_000_000;      // tamanho máximo do estado em bytes

export default {
  async fetch(request, env) {
    const cors = corsHeaders(request, env);
    if (request.method === 'OPTIONS') return new Response(null, { status: cors ? 204 : 403, headers: cors || {} });

    try {
      const res = await rotear(request, env);
      if (cors) for (const [k, v] of Object.entries(cors)) res.headers.set(k, v);
      return res;
    } catch (e) {
      if (e instanceof HttpErro) return json({ erro: e.message }, e.status, cors);
      console.error(e);
      return json({ erro: 'Erro interno no servidor' }, 500, cors);
    }
  },
};

async function rotear(request, env) {
  const url = new URL(request.url);
  const rota = `${request.method} ${url.pathname.replace(/\/+$/, '') || '/'}`;

  switch (rota) {
    case 'GET /':
    case 'GET /saude':
      return json({ ok: true, app: 'financeiro-api' });
    case 'POST /auth/cadastro':
      return cadastrar(request, env);
    case 'POST /auth/entrar':
      return entrar(request, env);
    case 'POST /auth/sair':
      return sair(request, env);
    case 'GET /estado':
      return lerEstado(request, env);
    case 'PUT /estado':
      return salvarEstado(request, env);
    default:
      throw new HttpErro(404, 'Rota não encontrada');
  }
}

// ---------------------------------------------------------------------------
// Autenticação
// ---------------------------------------------------------------------------

async function cadastrar(request, env) {
  const { email, senha, codigo, aparelho } = await lerJson(request);
  if (!env.CODIGO_CADASTRO) throw new HttpErro(500, 'Código de cadastro não configurado no servidor');
  if (!igualSeguro(String(codigo || ''), env.CODIGO_CADASTRO)) throw new HttpErro(403, 'Código de cadastro incorreto');

  const existe = await env.DB.prepare('SELECT COUNT(*) AS n FROM usuarios').first();
  if (existe.n > 0) throw new HttpErro(403, 'O cadastro já foi feito. Use Entrar.');

  const mail = validarEmail(email);
  if (typeof senha !== 'string' || senha.length < 8) throw new HttpErro(400, 'A senha precisa ter pelo menos 8 caracteres');

  const salt = aleatorio(16);
  const hash = await hashSenha(senha, salt);
  const id = crypto.randomUUID();
  await env.DB.prepare('INSERT INTO usuarios (id, email, senha_hash, senha_salt, criado_em) VALUES (?, ?, ?, ?, ?)')
    .bind(id, mail, hash, salt, agora()).run();

  const token = await criarSessao(env, id, aparelho);
  return json({ token, email: mail }, 201);
}

async function entrar(request, env) {
  const { email, senha, aparelho } = await lerJson(request);
  const mail = validarEmail(email);
  const chave = 'login:' + mail;

  const t = await env.DB.prepare('SELECT falhas, bloqueado_ate FROM tentativas WHERE chave = ?').bind(chave).first();
  if (t && t.bloqueado_ate && t.bloqueado_ate > agora()) {
    throw new HttpErro(429, `Muitas tentativas erradas. Tente de novo em ${BLOQUEIO_MIN} minutos.`);
  }

  const u = await env.DB.prepare('SELECT id, senha_hash, senha_salt FROM usuarios WHERE email = ?').bind(mail).first();
  // Calcula o hash mesmo se o e-mail não existir, para não revelar quais e-mails existem pelo tempo de resposta
  const hash = await hashSenha(String(senha || ''), u ? u.senha_salt : 'AAAAAAAAAAAAAAAAAAAAAA');
  if (!u || !igualSeguro(hash, u.senha_hash)) {
    const falhas = (t ? t.falhas : 0) + 1;
    const bloqueio = falhas >= MAX_FALHAS ? new Date(Date.now() + BLOQUEIO_MIN * 60000).toISOString() : null;
    await env.DB.prepare(
      'INSERT INTO tentativas (chave, falhas, bloqueado_ate) VALUES (?, ?, ?) ON CONFLICT(chave) DO UPDATE SET falhas = excluded.falhas, bloqueado_ate = excluded.bloqueado_ate'
    ).bind(chave, bloqueio ? 0 : falhas, bloqueio).run();
    throw new HttpErro(401, 'E-mail ou senha incorretos');
  }

  await env.DB.prepare('DELETE FROM tentativas WHERE chave = ?').bind(chave).run();
  const token = await criarSessao(env, u.id, aparelho);
  return json({ token, email: mail });
}

async function sair(request, env) {
  const token = tokenDoPedido(request);
  if (token) await env.DB.prepare('DELETE FROM sessoes WHERE token_hash = ?').bind(await sha256(token)).run();
  return json({ ok: true });
}

async function criarSessao(env, usuarioId, aparelho) {
  const token = aleatorio(32);
  const expira = new Date(Date.now() + SESSAO_DIAS * 86400000).toISOString();
  await env.DB.batch([
    env.DB.prepare('DELETE FROM sessoes WHERE expira_em < ?').bind(agora()),
    env.DB.prepare('INSERT INTO sessoes (token_hash, usuario_id, aparelho, criado_em, expira_em) VALUES (?, ?, ?, ?, ?)')
      .bind(await sha256(token), usuarioId, limparAparelho(aparelho), agora(), expira),
  ]);
  return token;
}

async function usuarioLogado(request, env) {
  const token = tokenDoPedido(request);
  if (!token) throw new HttpErro(401, 'Faça login para continuar');
  const s = await env.DB.prepare('SELECT usuario_id, expira_em, aparelho FROM sessoes WHERE token_hash = ?')
    .bind(await sha256(token)).first();
  if (!s || s.expira_em < agora()) throw new HttpErro(401, 'Sessão expirada. Entre de novo.');
  return s;
}

// ---------------------------------------------------------------------------
// Estado do app
// ---------------------------------------------------------------------------

async function lerEstado(request, env) {
  const s = await usuarioLogado(request, env);
  const e = await env.DB.prepare('SELECT dados, versao, atualizado_em, aparelho FROM estados WHERE usuario_id = ?')
    .bind(s.usuario_id).first();
  if (!e) return json({ versao: 0, dados: null });
  return json({ versao: e.versao, atualizado_em: e.atualizado_em, aparelho: e.aparelho, dados: JSON.parse(e.dados) });
}

async function salvarEstado(request, env) {
  const s = await usuarioLogado(request, env);
  const texto = await request.text();
  if (texto.length > MAX_ESTADO) throw new HttpErro(413, 'Dados grandes demais');
  let corpo;
  try { corpo = JSON.parse(texto); } catch { throw new HttpErro(400, 'JSON inválido'); }

  const { dados, versao_base } = corpo;
  if (!dados || typeof dados !== 'object' || !Array.isArray(dados.recurring) || !Array.isArray(dados.transactions)) {
    throw new HttpErro(400, 'Formato de dados inválido');
  }
  if (!Number.isInteger(versao_base) || versao_base < 0) throw new HttpErro(400, 'versao_base inválida');

  const atual = await env.DB.prepare('SELECT versao, atualizado_em, aparelho, dados FROM estados WHERE usuario_id = ?')
    .bind(s.usuario_id).first();
  const versaoAtual = atual ? atual.versao : 0;

  // Outro aparelho salvou antes: devolve a versão do servidor para o app decidir
  if (versao_base !== versaoAtual) {
    return json({
      erro: 'conflito',
      versao: versaoAtual,
      atualizado_em: atual && atual.atualizado_em,
      aparelho: atual && atual.aparelho,
      dados: atual ? JSON.parse(atual.dados) : null,
    }, 409);
  }

  const nova = versaoAtual + 1;
  const quando = agora();
  // O WHERE versao = ? impede que duas gravações ao mesmo tempo passem uma por cima da outra
  const r = atual
    ? await env.DB.prepare('UPDATE estados SET dados = ?, versao = ?, atualizado_em = ?, aparelho = ? WHERE usuario_id = ? AND versao = ?')
      .bind(JSON.stringify(dados), nova, quando, s.aparelho, s.usuario_id, versaoAtual).run()
    : await env.DB.prepare('INSERT OR IGNORE INTO estados (usuario_id, dados, versao, atualizado_em, aparelho) VALUES (?, ?, ?, ?, ?)')
      .bind(s.usuario_id, JSON.stringify(dados), nova, quando, s.aparelho).run();
  if (!r.meta.changes) throw new HttpErro(409, 'conflito');

  return json({ versao: nova, atualizado_em: quando });
}

// ---------------------------------------------------------------------------
// Utilidades
// ---------------------------------------------------------------------------

class HttpErro extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

function json(obj, status = 200, extra) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...(extra || {}) },
  });
}

async function lerJson(request) {
  try { return await request.json(); } catch { throw new HttpErro(400, 'JSON inválido'); }
}

function corsHeaders(request, env) {
  const origin = request.headers.get('Origin');
  if (!origin) return {};
  const permitidas = String(env.ORIGENS_PERMITIDAS || '').split(',').map((s) => s.trim()).filter(Boolean);
  if (!permitidas.includes(origin)) return null;
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

function tokenDoPedido(request) {
  const h = request.headers.get('Authorization') || '';
  return h.startsWith('Bearer ') ? h.slice(7).trim() : null;
}

function validarEmail(email) {
  const e = String(email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) || e.length > 200) throw new HttpErro(400, 'E-mail inválido');
  return e;
}

function limparAparelho(a) {
  return String(a || 'Aparelho').replace(/[^\p{L}\p{N} .\-()]/gu, '').slice(0, 40) || 'Aparelho';
}

const agora = () => new Date().toISOString();

function b64url(bytes) {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function aleatorio(n) {
  return b64url(crypto.getRandomValues(new Uint8Array(n)));
}

async function sha256(texto) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto));
  return b64url(new Uint8Array(d));
}

async function hashSenha(senha, salt) {
  const chave = await crypto.subtle.importKey('raw', new TextEncoder().encode(senha), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: ITERACOES }, chave, 256);
  return b64url(new Uint8Array(bits));
}

// Compara sem vazar pelo tempo de resposta quantos caracteres batem
function igualSeguro(a, b) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
