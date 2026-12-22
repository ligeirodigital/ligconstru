# LigConstru

ERP na nuvem para lojas de material de construção: orçamento por medida (m², m, m³ → caixas, barras, sacos), estoque em vários locais, clientes e obras, e envio do orçamento pelo WhatsApp com link de aprovação.

Stack: Next.js 16 (App Router, Server Actions) + Supabase (Postgres com RLS, Auth). Hospedagem prevista: Vercel.

## O que já existe (Fase 1)

- Cadastro e login, criação da empresa com loja e locais "Loja" e "Depósito"
- Papéis: dono, gerente, vendedor, caixa, estoquista (aplicados no banco por RLS)
- Produtos com unidade base e embalagens (fator de conversão, venda fracionada ou não), NCM/CEST, perda sugerida
- Estoque como livro de movimentos: entrada, saída, ajuste e transferência entre locais; saldo mostrado também em embalagens
- Clientes PF/PJ com várias obras (endereço de entrega)
- Orçamentos numerados por empresa, com cálculo por medida da obra e perda, desconto, frete, impressão/PDF, envio no WhatsApp e link público para o cliente aprovar

## Rodar localmente

1. Aplique as migrations de `supabase/migrations/` em ordem (SQL Editor ou `supabase db push`). Tudo fica no schema `ligconstru`.
   Em Project Settings > Data API, inclua `ligconstru` em Exposed schemas.
2. Copie `.env.example` para `.env.local` e preencha URL e chave publishable.
3. `npm install` e `npm run dev`.

## Testes

- Conversão de unidades: `node --test src/lib/units.test.ts`
- Isolamento entre empresas (RLS), num Postgres local:
  ```
  psql -d teste -f supabase/tests/auth_stub.sql
  for f in supabase/migrations/*.sql; do psql -d teste -f $f; done
  psql -d teste -f supabase/tests/rls_test.sql
  ```

## Próximas fases

Pedido de venda com reserva de estoque, PDV, NF-e/NFC-e via API fiscal (Focus NFe), entregas e romaneio, financeiro e comissões. Plano completo no documento do projeto.
