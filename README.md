# Slipp — Emissão de recibos em PDF

Aplicação web para cadastrar produtos e clientes, registrar vendas e emitir recibos de cobrança em PDF, com download direto para a máquina.

## Requisitos

- Node.js 22.18 ou superior (executa TypeScript direto, sem compilar o servidor)
- Banco [Turso](https://turso.tech) (SQLite na nuvem) — opcional em desenvolvimento

## Como rodar

```bash
npm install
cp .env.example .env   # preencha a URL e o token do Turso
npm start              # compila o frontend e sobe em http://localhost:3000
```

- `npm run dev` recompila o frontend e reinicia o servidor ao salvar arquivos.
- `npm run typecheck` verifica os tipos do backend, dos testes e do frontend (`tsc` em modo `strict`).
- `npm run build` compila só o frontend (`web/` → `public/js/`).
- `npm test` executa os testes (banco em memória; não usa o Turso).

### Deploy na Vercel

O projeto já está pronto para deploy pela Vercel conectada ao repositório (Git):

1. Crie o banco no Turso e gere o token (veja `.env.example`).
2. Importe o repositório na Vercel. O `vercel.json` já define instalação e build; não é preciso escolher framework.
3. Em **Settings → Environment Variables**, cadastre `TURSO_DATABASE_URL` e `TURSO_AUTH_TOKEN`. O `.env` não vai para a Vercel.
4. Faça o deploy (um preview primeiro) e confira: abrir uma venda e baixar o recibo testa banco e PDF juntos.

Como funciona: `npm run build:vercel` (`scripts/build-vercel.ts`) gera `.vercel/output/` no formato Build Output API v3, que a Vercel publica como está:

- `static/`: cópia de `public/` (HTML, CSS e o JS compilado), servida pela CDN.
- `functions/api.func/`: o backend compilado para JavaScript (`tsconfig.vercel.json`), com as dependências de produção, o logo e a fonte da assinatura. Atende todas as rotas `/api/*` pelo `src/handler.ts`, que monta o mesmo app Express do `src/server.ts`, sem `app.listen`, e reaproveita a conexão com o banco entre requisições.

Na Vercel o disco é somente leitura, então o app se recusa a iniciar sem `TURSO_DATABASE_URL` (as rotas `/api` respondem 500 com essa mensagem no log da função). Para testar a saída localmente: `npm run build && npm run build:vercel`.

### TypeScript

Todo o código é TypeScript em modo `strict`:

- **Backend e testes** (`src/`, `test/`): o Node executa os arquivos `.ts` diretamente (remoção de tipos nativa), então não há etapa de build no servidor; o `tsc` só verifica os tipos (`tsconfig.json`). Por isso o código usa apenas sintaxe apagável (`erasableSyntaxOnly`: sem `enum`, `namespace` ou parâmetros de construtor com modificador) e importa com a extensão `.ts`.
- **Frontend** (`web/`): compilado pelo `tsc` (`web/tsconfig.json`) para módulos ES em `public/js/`, sem bundler. `public/js/` é gerado: não edite nem versione. O contrato JSON da API está em `web/types.ts`.

### Banco de dados (Turso)

O app usa SQLite pelo cliente libSQL (`@libsql/client`), que fala tanto com um banco Turso quanto com um arquivo local. As tabelas são criadas automaticamente na primeira execução.

```bash
turso db create slipp
turso db show slipp --url        # → TURSO_DATABASE_URL
turso db tokens create slipp     # → TURSO_AUTH_TOKEN
```

| Variável | Descrição |
|---|---|
| `TURSO_DATABASE_URL` | URL do banco, ex. `libsql://slipp-minhaorg.turso.io`. Vazia → arquivo local `data/slipp.db` |
| `TURSO_AUTH_TOKEN` | Token de acesso do banco (obrigatório com URL remota) |
| `PORT` | Porta do servidor (padrão `3000`) |

`npm start` e `npm run dev` leem o arquivo `.env` (via `node --env-file-if-exists`). O `.env` está no `.gitignore`: nunca versione o token. Em hospedagens, configure as mesmas variáveis no painel do serviço.

## Uso

1. **Início** — tela inicial com acesso rápido (Vendas, Clientes, Produtos, Empresa), resumo de vendas do dia/mês e últimas vendas. Enquanto faltar empresa, produtos ou clientes, mostra os primeiros passos.
2. **Empresa** — nome, CPF/CNPJ, endereço, cidade, telefone e e-mail do emitente. Esses dados aparecem no cabeçalho e na assinatura do recibo (o endereço não é impresso); nas vendas pagas por PIX, o CPF/CNPJ aparece também ao lado da forma de pagamento. Um banco novo já nasce com os dados da Gran Detail Revitalização e Higienização LTDA. (definidos em `DEFAULT_COMPANY`, `src/domain/company.ts`); o e-mail fica em branco para completar.
3. **Produtos** — cadastre os produtos com preço. Excluir um produto apenas o oculta; vendas antigas não são alteradas.
4. **Clientes** — cadastre nome, CPF/CNPJ, telefone, e-mail e endereço. A lista tem busca (nome, documento, telefone ou e-mail) e mostra o total comprado por cliente, com atalhos para **Nova venda** e para as vendas do cliente. Excluir apenas oculta o cliente.
5. **Vendas** — no topo da tela fica o formulário de nova venda: selecione o cliente cadastrado, adicione itens (o preço vem do cadastro e pode ser ajustado), desconto e forma de pagamento.
   Clique em **Salvar venda**: você é levado à tela de detalhes da venda.
6. **Detalhes da venda** (`#sale/<uuid>`) — cliente, itens, totais, data, pagamento e observações, com botões **Baixar recibo (PDF)**, **Visualizar**, **Editar recibo** e excluir.
   **Editar recibo** (`#edit-sale/<uuid>`) abre o formulário preenchido com a venda: é possível trocar cliente, itens, preços, desconto, data, pagamento e observações. O número do recibo é mantido, os totais são recalculados e os dados do cliente são copiados de novo do cadastro. Cliente e produtos da própria venda continuam selecionáveis mesmo se tiverem sido excluídos depois.
   **Marcar como pago** encerra a venda: ela ganha o selo **Pago** e não pode ser editada nem excluída até ser reaberta em **Reabrir venda**.
7. **Vendas registradas** — abaixo do formulário, na mesma tela, a lista de todas as vendas, com botões para **Detalhes**, **Baixar PDF**, **Visualizar** no navegador ou excluir.

Os dados do cliente são copiados para a venda no momento do registro: editar ou excluir o cliente depois não altera recibos já emitidos.

Cada venda é identificada por um **UUID v7** (campo `id`, ordenado pela data de criação e impossível de adivinhar), usado nas URLs e na API. O número do recibo continua sequencial, mas não serve de endereço: `/api/sales/1` responde 404, então não dá para abrir outras vendas trocando o número na URL.

O recibo traz número (começa em 487259 e avança de 13 em 13: 487259, 487272, 487285…; vem no campo `receipt_number` das vendas), valor por extenso, itens, subtotal/desconto/total, forma de pagamento, local e data por extenso e linha de assinatura.

## Convenção de idioma

Código (identificadores, banco, rotas, campos JSON, comentários e testes) em **inglês**. Textos exibidos ao usuário (interface, mensagens de erro da API, PDF) em **português**.

## API

| Método | Rota | Descrição |
|---|---|---|
| GET/PUT | `/api/company` | Dados do emitente |
| GET/POST | `/api/products` | Listar (`?all=1` inclui excluídos) / criar |
| GET/PUT/DELETE | `/api/products/:id` | Consultar / editar / excluir |
| GET/POST | `/api/customers` | Listar com totais de compras (`?q=` filtra por nome, documento, telefone ou e-mail) / criar |
| GET/PUT/DELETE | `/api/customers/:id` | Consultar / editar / excluir |
| PUT/DELETE | `/api/sales/:id/payment` | Marcar como paga (encerra) / reabrir |
| GET/POST | `/api/sales` | Listar / registrar venda (`customer_id` obrigatório) |
| GET/PUT/DELETE | `/api/sales/:id` (UUID) | Consultar (com itens) / editar (mesmo corpo do POST; mantém o número do recibo) / excluir |
| GET | `/api/sales/:id/receipt` (UUID) | Baixa o PDF (`?inline=1` abre no navegador) |
| GET | `/api/payment-methods` | Formas de pagamento aceitas |

As listagens de produtos, clientes e vendas aceitam paginação: com `?page=1` (e, opcionalmente, `page_size`, padrão 10 e máximo 100, e `q` para buscar) a resposta passa a ser `{ items, total, page, page_size }`. Sem `page`, devolvem a lista completa. A busca ignora acentos e maiúsculas.

Valores monetários trafegam sempre em **centavos** (inteiros), por exemplo `price_cents: 4990` = R$ 49,90. Erros retornam `{ "error": "mensagem" }`.

## Arquitetura

### Backend — Hexagonal (Ports & Adapters)

```
src/
  domain/            regras de negócio puras (entidades, validação, cálculo de totais, erros)
  application/       casos de uso (services) e portas (ports.ts: interfaces dos repositórios e do gerador de PDF)
  adapters/
    http/            adaptador de entrada: Express, rotas, mapeamento de erros → status HTTP
    sqlite/          adaptadores de saída: repositórios SQLite via libSQL (Turso ou arquivo local)
    pdf/             adaptador de saída: recibo com PDFKit
  shared/            utilitários puros (formatação, valor por extenso)
  config.ts          variáveis de ambiente (banco, porta)
  container.ts       composition root: liga cada porta ao seu adaptador
  server.ts          ponto de entrada (servidor local)
  handler.ts         ponto de entrada serverless (Vercel)
```

Dependências apontam sempre para dentro: `adapters → application → domain`. O núcleo nunca importa um adaptador, por isso os casos de uso são testados com repositórios falsos em memória (`test/unit/saleService.test.ts`).

### Frontend — Componentes (TypeScript → ES modules)

```
web/                 código-fonte do frontend (compilado para public/js/)
  types.ts           contrato JSON da API (Sale, Customer, Analytics…)
  core/              Component<Props> (classe base), html`` (template com escape), store, router, forms, toast, tooltip
  services/api.ts    cliente HTTP tipado
  state/appStore.ts  estado global + actions (únicas que chamam a API)
  components/        componentes reutilizáveis (SalesTable, SaleItemsEditor, Autocomplete, ColumnChart, Modal…)
  pages/             páginas que compõem componentes (HomePage, SalesPage, NewSalePage, AnalyticsPage…)
public/
  index.html, styles.css   casca e estilos
  js/                gerado por `npm run build`
```

Cada componente estende `Component`, declara `template()` e assina o store; filhos são encaixados via `data-slot` e mantêm o próprio estado entre re-renderizações.

### Testes

```
test/unit/           domínio e casos de uso (sem banco nem HTTP)
test/integration/    API completa com SQLite em memória
```

`data/` guarda o banco local quando o Turso não está configurado (criado automaticamente, ignorado no git).
