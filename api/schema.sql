-- Estrutura do banco D1 (SQLite) da API do Financeiro.
-- Para aplicar: npx wrangler d1 execute financeiro --remote --file=schema.sql

CREATE TABLE IF NOT EXISTS usuarios (
  id          TEXT PRIMARY KEY,
  email       TEXT NOT NULL UNIQUE,
  senha_hash  TEXT NOT NULL,
  senha_salt  TEXT NOT NULL,
  criado_em   TEXT NOT NULL
);

-- Cada aparelho logado tem uma sessão. Guardamos só o hash do token.
CREATE TABLE IF NOT EXISTS sessoes (
  token_hash  TEXT PRIMARY KEY,
  usuario_id  TEXT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  aparelho    TEXT,
  criado_em   TEXT NOT NULL,
  expira_em   TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessoes_usuario ON sessoes(usuario_id);

-- O estado completo do app (o mesmo JSON que fica no aparelho), com número de versão.
CREATE TABLE IF NOT EXISTS estados (
  usuario_id     TEXT PRIMARY KEY REFERENCES usuarios(id) ON DELETE CASCADE,
  dados          TEXT NOT NULL,
  versao         INTEGER NOT NULL,
  atualizado_em  TEXT NOT NULL,
  aparelho       TEXT
);

-- Tentativas de login erradas, para bloquear quem tenta adivinhar a senha.
CREATE TABLE IF NOT EXISTS tentativas (
  chave          TEXT PRIMARY KEY,
  falhas         INTEGER NOT NULL,
  bloqueado_ate  TEXT
);
