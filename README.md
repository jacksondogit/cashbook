# Financeiro

App de finanças pessoais para iPhone (PWA). Funciona no navegador, instala na Tela de Início e abre sem internet. Os dados ficam só no aparelho.

Versão atual: 2.0. A auditoria completa está em `reviews/audit-plan-full.md`.

## O que tem

- **Mês**: entradas, gastos fixos, gastos do mês e quanto vai para cada meta. Mostra a sobra prevista, a fatura do cartão e o que já foi pago.
- **Lançamentos**: avulsos, mensais ou parcelados. Ao editar um gasto fixo, escolha se a mudança vale só para aquele mês ou daqui para frente.
- **Gráficos**: rosca com os gastos por categoria e barras com gastos fixos e do mês nos últimos 6 meses.
- **Cartões**: fatura separada por cartão, com dia de vencimento e aviso quando está perto de vencer.
- **Metas**: reserva de emergência, viagens e compras, com previsão de quando cada uma será atingida.
- **Projeção**: sobra mês a mês e saldo das metas nos próximos 6, 12 ou 24 meses.
- **Nuvem**: conta própria com sincronização entre aparelhos, funcionando também sem internet. O servidor fica na pasta `api` (veja `api/README.md`).
- **Backup**: exporta e importa um arquivo `.json`.

## Rodar no computador

1. Abra a pasta no VS Code.
2. Instale a extensão **Live Server**.
3. Clique com o botão direito em `index.html` e escolha **Open with Live Server**.

## Publicar e instalar no iPhone

1. Envie a pasta para um repositório no GitHub.
2. Em *Settings > Pages*, escolha a branch `main` e a pasta raiz.
3. Abra o endereço gerado no **Safari** do iPhone, toque em Compartilhar e em **Adicionar à Tela de Início**.

Depois de publicar uma versão nova, mude o número em `CACHE` no arquivo `sw.js` (por exemplo, `financeiro-v2`).

## Estrutura

```
index.html            página principal
css/styles.css        visual (tema claro e escuro)
js/util.js            formatação de dinheiro, meses e ícones
js/store.js           onde os dados são salvos e categorias padrão
js/calc.js            cálculos do mês, metas e projeção
js/app.js             telas e formulários
js/sync.js            sincronização com a API
js/config.js          endereço da API
api/                  servidor (Cloudflare Workers + banco D1)
sw.js                 funcionamento offline
manifest.webmanifest  nome e ícone do app instalado
icons/                ícones
```
