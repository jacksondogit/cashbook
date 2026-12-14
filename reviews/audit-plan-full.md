# Auditoria completa: Financeiro (PWA)

**Data**: 13/12/2026
**Modo**: saúde do repositório (projeto inteiro, versão 1.0 → 1.1)
**Fonte**: `index.html`, `css/styles.css`, `js/*.js`, `sw.js`, `manifest.webmanifest`
**Lentes aplicadas**: 8 de 10
**Lentes puladas**: Backend (não há servidor nem Rust; tudo roda no navegador) e DX (o app não é uma ferramenta para desenvolvedores)

---

## Veredito geral: APROVADO COM MUDANÇAS (mudanças já aplicadas na 1.1)

A base é sólida para um app pessoal: sem dependências, funciona offline e os dados não saem do aparelho. Os problemas sérios estavam em três pontos: um erro de leitura de valores que transformava "1.500" em R$ 1,50, controles que não eram botões de verdade (ruins para VoiceOver e teclado) e a exclusão de meta que reescrevia o passado. Os três foram corrigidos nesta versão.

## Veredito por lente

| # | Lente | Veredito | Críticos | Recomendações |
|---|-------|----------|----------|---------------|
| 1 | Design | Aprovado com mudanças | 0 | 4 |
| 2 | UX | Aprovado com mudanças | 2 | 4 |
| 3 | Frontend | Aprovado com mudanças | 1 | 3 |
| 4 | Backend | Pulada | | |
| 5 | Estrutura | Aprovado | 0 | 2 |
| 6 | Manutenção do repositório | Aprovado | 0 | 2 |
| 7 | Prontidão para produção | Aprovado com mudanças | 1 | 3 |
| 8 | DX | Pulada | | |
| 9 | Desempenho | Aprovado | 0 | 1 |
| 10 | Acessibilidade | Precisava de retrabalho | 3 | 2 |

## Problemas críticos

| # | Problema | Lentes | Arquivos | Impacto | Correção | Status |
|---|----------|--------|----------|---------|----------|--------|
| 1 | "1.500" era lido como 1,5 | Frontend, Produção, UX | `js/util.js` | Valor errado salvo sem aviso | `parseMoney` reconhece ponto como separador de milhar | Corrigido |
| 2 | Linhas clicáveis eram `div`/`li` | Acessibilidade, UX | `js/app.js` | VoiceOver não anuncia como botão, teclado não alcança | Tudo virou `button` com rótulo | Corrigido |
| 3 | Painel sem Esc, sem prender o foco e sem devolver o foco | Acessibilidade | `js/app.js` | Usuário de teclado "perde" a página atrás do painel | Esc fecha, Tab circula no painel, fundo fica `inert`, foco volta ao botão de origem | Corrigido |
| 4 | Texto das abas inativas com contraste baixo (cerca de 3:1 a 11px) | Acessibilidade, Design | `css/styles.css` | Difícil de ler no sol | Abas e borda do círculo de "pago" usam `--muted` | Corrigido |
| 5 | Excluir meta apagava aportes antigos e mudava a sobra de meses passados | UX, Produção | `js/app.js` | Histórico deixa de bater com a realidade | Nova opção "Arquivar e manter o histórico" | Corrigido |
| 6 | Aviso (toast) cobria os botões do painel | UX | `css/styles.css` | Botão "Salvar" escondido por 2 segundos | Aviso passou para o topo | Corrigido |
| 7 | Backup importado sem validação de formato | Produção | `js/store.js` | Arquivo corrompido podia quebrar a tela | Itens sem id ou com mês inválido são descartados | Corrigido |

## Problemas que aparecem em mais de uma lente

| Tema | Lentes | Causa | Correção única |
|------|--------|-------|----------------|
| Interação baseada em `div` com `data-action` | Acessibilidade, UX, Frontend | Delegação de eventos facilitou usar qualquer elemento | Regra do projeto: tudo que tem `data-action` é `button` |
| Re-render apaga o foco | Acessibilidade, Frontend | `innerHTML` substitui a tela inteira | `render()` guarda e restaura o foco no mesmo controle |
| Dados ficam só no aparelho | Produção, UX | Escolha de arquitetura (sem servidor) | Lembrete de backup a cada 30 dias e pedido de armazenamento persistente; sincronização fica para uma versão futura |

## Todas as recomendações

| # | Recomendação | Lente | Arquivos | Status |
|---|-------------|-------|----------|--------|
| 1 | Gráfico de rosca dos gastos, com no máximo 6 fatias (5 maiores + "outras") | Design | `js/app.js` | Feito |
| 2 | Lista ao lado da rosca funciona como legenda, com valor e porcentagem, para a cor nunca ser a única pista | Acessibilidade, Design | `js/app.js` | Feito |
| 3 | Fatura separada por cartão, com dia de vencimento e alerta de até 5 dias | UX | `js/app.js`, `js/store.js` | Feito |
| 4 | Gastos fixos x do mês nos últimos 6 meses (barras empilhadas, cores validadas para daltonismo) | Design | `js/app.js`, `css/styles.css` | Feito |
| 5 | Editar e criar categorias próprias | UX | `js/store.js`, `js/app.js` | Próxima versão |
| 6 | Separar `app.js` (cerca de 1.300 linhas) em `views/` e `sheets/` | Estrutura | `js/app.js` | Próxima versão |
| 7 | Testes automáticos para `calc.js` (é onde estão as contas) | Manutenção | `js/calc.js` | Próxima versão |
| 8 | Trocar a versão do cache automaticamente a cada publicação | Produção | `sw.js` | Próxima versão |
| 9 | Previsão das metas recalcula até 600 meses por meta a cada tela | Desempenho | `js/calc.js` | Aceitável com poucas metas; a tela do mês já não calcula a previsão |
| 10 | Busca por lançamento | UX | `js/app.js` | Próxima versão |

---

# Relatórios por lente

## 1. Design

**Veredito**: aprovado com mudanças

O sistema visual é consistente: uma única escala de raios (12, 18, 24), cores em variáveis CSS com tema claro e escuro, números com largura fixa (`tabular-nums`) em todos os valores. Comparado às referências enviadas (Float e Livro de Contas), faltava um resumo visual de categorias e a leitura de tendência; os dois foram adicionados.

**Cobertura de estados**

| Tela | Vazio | Com dados | Negativo | Escuro | Claro |
|------|-------|-----------|----------|--------|-------|
| Mês | Sim | Sim | Sim (sobra em vermelho) | Sim | Sim |
| Metas | Sim | Sim | Atrasada para o prazo | Sim | Sim |
| Projeção | Sem dados some a tendência | Sim | Barras vermelhas | Sim | Sim |
| Ajustes | Sem cartões mostra explicação | Sim | | Sim | Sim |

Recomendações: rosca (feito), tendência (feito), contraste das abas (feito), cores de categoria pálidas no tema claro têm contraste baixo contra o fundo branco; a lista com valores compensa, mas vale escurecer essas cores numa próxima versão.

## 2. UX

**Veredito**: aprovado com mudanças

**Jornada principal**: abrir o app → ver a sobra → marcar o que pagou → lançar um gasto pelo + → conferir metas. Todos os passos têm resposta visual (aviso no topo, círculo marcado, totais atualizados).

Críticos: exclusão de meta reescrevendo o passado (corrigido com "arquivar") e aviso cobrindo botões (corrigido). Recomendações: marcar a fatura inteira de uma vez (feito), categorias próprias, busca, desfazer após excluir.

## 3. Frontend

**Veredito**: aprovado com mudanças

JavaScript sem framework, carregado com `defer` em ordem fixa. Todo texto digitado passa por `esc()` antes de ir para o HTML, então não há risco de código injetado. Crítico: leitura de "1.500" (corrigido). Recomendações: restaurar o foco após `render()` (feito), extrair os painéis para arquivos próprios, trocar `alert` de erro de armazenamento por um aviso na tela.

## 5. Estrutura

**Veredito**: aprovado

Dependências em uma direção só: `util` ← `store` ← `calc` ← `app`. `calc.js` não toca na tela e `store.js` não faz contas, o que facilita testar. Recomendação: dividir `app.js` por tela quando passar de 1.500 linhas.

## 6. Manutenção do repositório

**Veredito**: aprovado

README com instruções de execução e publicação, `.gitignore` bloqueia arquivos de backup (que têm dados reais). Recomendações: adicionar um formatador (Prettier) e testes de `calc.js`.

## 7. Prontidão para produção

**Veredito**: aprovado com mudanças

| Falha possível | O que acontece | Proteção |
|----------------|----------------|----------|
| Safari apaga dados do site | Perda de tudo | App instalado na Tela de Início tem armazenamento próprio; pedido de armazenamento persistente; lembrete de backup |
| Backup corrompido | Tela quebrava | Validação na importação (corrigido) |
| Versão antiga presa no cache | Usuário não vê a atualização | Service worker busca a rede primeiro; versão do cache trocada para `financeiro-v1.1` |
| Sem internet | | Funciona a partir do cache |

## 9. Desempenho

**Veredito**: aprovado

Volume de dados pequeno (centenas de lançamentos). O único laço longo é a previsão das metas, que agora só roda na aba Metas. Nenhum ouvinte de evento é criado a cada render (delegação em `#view`).

## 10. Acessibilidade

**Veredito**: precisava de retrabalho, corrigido na 1.1

| Item | Antes | Agora |
|------|-------|-------|
| Linhas clicáveis | `div` sem papel | `button` com `aria-label` |
| Círculo de pago | botão com rótulo | mantido, com `aria-pressed` |
| Painéis | sem Esc, foco solto | Esc, foco preso, fundo `inert`, foco devolvido |
| Rosca | | `role="img"` com descrição de todas as fatias; centro com `aria-live` |
| Cor como única pista | | Lista com nome, valor e porcentagem em todos os gráficos |
| Foco visível | padrão do navegador | contorno verde em `:focus-visible` |
| Movimento reduzido | respeitado | respeitado |

Recomendações pendentes: testar com VoiceOver no iPhone real e anunciar a troca de mês ao deslizar.

---

## Tokens do design (referência)

| Token | Escuro | Claro | Uso |
|-------|--------|-------|-----|
| `--bg` | #0B0E13 | #F3F5F8 | Fundo |
| `--surface` | #141922 | #FFFFFF | Cartões e painéis |
| `--text` | #EEF2F6 | #0F172A | Texto principal |
| `--muted` | #8C97A6 | #5E6B7E | Texto secundário |
| `--green` | #3DDC97 | #0E9F62 | Ação principal, entradas, sobra |
| `--amber` | #F5B94A | #C98510 | Gastos, alertas |
| `--blue` | #7AA7FF | #3B6FE0 | Guardado |
| `--red` | #FF6B6B | #DC3D43 | Valores negativos |
| `--c-fixo` | #8B7CF6 | #6A4CE2 | Gráfico de tendência |
| `--c-avulso` | #D28E05 | #C98510 | Gráfico de tendência |

Raios: 10px (ícone pequeno), 12px (campos), 18px (cartões), 24px (painel). Espaçamento em múltiplos de 2 e 4px.
