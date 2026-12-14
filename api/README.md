# API do Financeiro

Servidor que guarda os dados do app na nuvem (Cloudflare Workers + banco D1).

## Publicar pela primeira vez

Rode os comandos no terminal do VS Code, um de cada vez, a partir da pasta `api`:

```
cd api
npm install
npx wrangler login
npx wrangler d1 create financeiro
```

O último comando mostra um `database_id`. Copie o valor e cole no `wrangler.toml`, no lugar de `COLE-AQUI-O-ID-DO-BANCO`. Se o wrangler perguntar se quer adicionar o banco ao arquivo de configuração sozinho, responda que não, para não duplicar.

Ainda no `wrangler.toml`, troque `SEU-USUARIO` pelo seu usuário do GitHub.

```
npm run db:remoto
npm run deploy
npx wrangler secret put CODIGO_CADASTRO
```

- `db:remoto` cria as tabelas no banco.
- `deploy` publica a API e mostra o endereço dela (algo como `https://financeiro-api.seu-nome.workers.dev`). Na primeira vez a Cloudflare pede para escolher esse nome.
- `secret put` pede um código. Invente um código longo e guarde. Ele é usado uma única vez, para criar a sua conta, e impede que outra pessoa crie conta no seu servidor.

Abra `endereço-da-api/saude` no navegador. Se aparecer `{"ok":true,...}`, a API está no ar.

## Ligar o app

1. Coloque o endereço da API em `js/config.js`.
2. Envie para o GitHub (Commit e Sync Changes).
3. No app, vá em Ajustes > Entrar ou criar conta > Criar conta, usando o código do passo anterior.
4. Nos outros aparelhos, use Entrar com o mesmo e-mail e senha.

## Atualizar a API depois

```
npm run deploy
```

## Testar no computador

Copie `.dev.vars.exemplo` para `.dev.vars`, depois rode `npm run db:local` e `npm run dev`. A API fica em `http://localhost:8787`.

## Rotas

| Método | Caminho | O que faz |
|--------|---------|-----------|
| GET | /saude | Verifica se está no ar |
| POST | /auth/cadastro | Cria a conta (uma vez, com o código) |
| POST | /auth/entrar | Login, devolve um token |
| POST | /auth/sair | Encerra a sessão do aparelho |
| GET | /estado | Baixa os dados |
| PUT | /estado | Envia os dados com o número da versão; responde 409 se outro aparelho salvou antes |

## Segurança

- Senhas guardadas com PBKDF2-SHA256 (50 mil repetições, o máximo que cabe no limite de processamento do plano gratuito) e sal aleatório.
- Login bloqueado por 15 minutos depois de 5 senhas erradas.
- Tokens de sessão aleatórios; o banco guarda só o hash deles. Cada aparelho fica logado por 180 dias.
- Só os endereços listados em `ORIGENS_PERMITIDAS` conseguem chamar a API pelo navegador.
- O D1 guarda 7 dias de histórico. Se algo der errado, dá para voltar o banco a um ponto anterior com `npx wrangler d1 time-travel restore financeiro --timestamp=...`.
