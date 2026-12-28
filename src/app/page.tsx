import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  Boxes,
  Calculator,
  Check,
  ChartColumn,
  Clock,
  FileText,
  HardHat,
  MessageCircle,
  Ruler,
  ShieldCheck,
  Smartphone,
  Truck,
  Warehouse,
} from "lucide-react";

export const metadata: Metadata = {
  title: "LigConstru · Sistema para loja de material de construção",
  description:
    "Orçamento por medida em m², metro e m³, estoque em vários locais, clientes e obras e orçamento pelo WhatsApp. Gestão na nuvem para lojas de material de construção.",
};

const CTA = "/login?modo=cadastro";

const PAINS = [
  { t: "Conta errada no balcão", d: "O cliente pede 32 m² de piso e o vendedor faz a conta da caixa na calculadora. Um erro vira perda ou cliente voltando." },
  { t: "Orçamento que some", d: "Orçamento no papel ou no WhatsApp pessoal do vendedor, sem saber quantos viraram venda." },
  { t: "Estoque que não bate", d: "Mercadoria na loja, no depósito e no pátio, e ninguém sabe o saldo de cada lugar." },
];

const FEATURES = [
  { icon: Ruler, t: "Conversão de unidades sem erro", d: "Cadastre o piso em m² e a caixa de 2,16 m². O sistema calcula quantas caixas vender, já com a perda, e arredonda para embalagem fechada. Vale para metro, m³, saco, barra, rolo e milheiro." },
  { icon: MessageCircle, t: "Orçamento pelo WhatsApp", d: "Monte o orçamento em segundos e envie pelo WhatsApp com um link. O cliente vê os itens e aprova pelo celular, sem baixar nada." },
  { icon: Warehouse, t: "Estoque em vários locais", d: "Loja, depósito, pátio: saldo separado por local, entrada, saída, ajuste e transferência. O saldo aparece também em caixas e sacos." },
  { icon: HardHat, t: "Clientes e obras", d: "Cada cliente pode ter várias obras com endereço de entrega e contato no local. Tudo pronto para a entrega." },
  { icon: Calculator, t: "Calculadora da obra no orçamento", d: "Digite comprimento e largura, ou a espessura do contrapiso, e o sistema converte a medida em quantidade de venda." },
  { icon: ChartColumn, t: "Painel do dono", d: "Orçamentos em aberto, aprovados no mês, taxa de conversão e produtos abaixo do estoque mínimo, numa tela só." },
];

const STEPS = [
  { n: "1", t: "Crie a conta", d: "Cadastre a loja em 2 minutos. Já começamos com os locais Loja e Depósito." },
  { n: "2", t: "Suba seus produtos", d: "Cadastre na tela ou importe uma planilha com código, descrição, unidade e preço." },
  { n: "3", t: "Faça o primeiro orçamento", d: "Calcule pela medida da obra e mande no WhatsApp do cliente." },
];

const SOON = [
  { icon: FileText, t: "NF-e e NFC-e" },
  { icon: Smartphone, t: "PDV de balcão" },
  { icon: Truck, t: "Entregas e romaneio" },
  { icon: Boxes, t: "Pedido com reserva de estoque" },
];

const FAQ = [
  { q: "Preciso instalar alguma coisa?", a: "Não. O LigConstru funciona no navegador do computador, do tablet ou do celular." },
  { q: "Meus dados ficam separados dos de outras lojas?", a: "Sim. Cada empresa só enxerga os próprios dados, com regra aplicada direto no banco de dados, e cada usuário tem um papel: dono, gerente, vendedor, caixa ou estoquista." },
  { q: "Já emite nota fiscal?", a: "Ainda não. A emissão de NF-e e NFC-e é a próxima etapa do produto. Hoje o foco é orçamento, estoque e clientes." },
  { q: "Quanto custa?", a: "Estamos em fase de lançamento com condições especiais para as primeiras lojas. Crie a conta grátis e fale com a gente para saber os valores." },
];

export default function Home() {
  return (
    <div className="bg-white">
      <header className="sticky top-0 z-20 border-b border-stone-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <Link href="/" className="text-lg font-bold text-brand-600">LigConstru</Link>
          <nav className="hidden gap-6 text-sm text-stone-700 md:flex">
            <a href="#recursos" className="hover:text-brand-700">Recursos</a>
            <a href="#como-funciona" className="hover:text-brand-700">Como funciona</a>
            <a href="#planos" className="hover:text-brand-700">Planos</a>
            <a href="#duvidas" className="hover:text-brand-700">Dúvidas</a>
          </nav>
          <div className="flex gap-2">
            <Link href="/login" className="btn-secondary hidden sm:inline-flex">Entrar</Link>
            <Link href={CTA} className="btn-primary">Teste grátis</Link>
          </div>
        </div>
      </header>

      <main>
        <section className="bg-gradient-to-b from-brand-50 to-white">
          <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-16 md:grid-cols-2 md:py-24">
            <div className="space-y-6">
              <p className="inline-flex rounded-full bg-brand-100 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-brand-700">
                Para lojas de material de construção
              </p>
              <h1 className="text-4xl font-bold leading-tight tracking-tight md:text-5xl">
                Orçamento por medida, estoque em vários locais e cliente aprovando pelo WhatsApp.
              </h1>
              <p className="text-lg text-stone-600">
                O LigConstru converte m², metro e m³ em caixas, barras e sacos sem erro, controla o estoque da loja e do
                depósito e organiza clientes e obras. Tudo na nuvem, do balcão ao celular.
              </p>
              <div className="flex flex-wrap gap-3">
                <Link href={CTA} className="btn-primary px-6 py-3 text-base">
                  Criar conta grátis <ArrowRight size={18} />
                </Link>
                <a href="#como-funciona" className="btn-secondary px-6 py-3 text-base">Ver como funciona</a>
              </div>
              <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-stone-600">
                <li className="flex items-center gap-1.5"><Check size={16} className="text-green-600" /> Sem instalação</li>
                <li className="flex items-center gap-1.5"><Check size={16} className="text-green-600" /> Sem cartão para testar</li>
                <li className="flex items-center gap-1.5"><Check size={16} className="text-green-600" /> Funciona no celular</li>
              </ul>
            </div>
            <QuoteMock />
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-16">
          <h2 className="text-center text-3xl font-bold">O balcão da loja de material é diferente</h2>
          <p className="mx-auto mt-3 max-w-2xl text-center text-stone-600">Sistemas genéricos não entendem metro, caixa e milheiro. É aí que nasce o prejuízo.</p>
          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {PAINS.map((p) => (
              <div key={p.t} className="rounded-xl border border-red-100 bg-red-50/40 p-6">
                <h3 className="font-semibold text-red-900">{p.t}</h3>
                <p className="mt-2 text-sm text-stone-700">{p.d}</p>
              </div>
            ))}
          </div>
        </section>

        <section id="recursos" className="bg-stone-50 py-16">
          <div className="mx-auto max-w-6xl px-4">
            <h2 className="text-center text-3xl font-bold">Feito para o seu dia a dia</h2>
            <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map((f) => (
                <div key={f.t} className="card">
                  <f.icon className="text-brand-600" size={28} />
                  <h3 className="mt-3 font-semibold">{f.t}</h3>
                  <p className="mt-2 text-sm text-stone-600">{f.d}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="como-funciona" className="mx-auto max-w-6xl px-4 py-16">
          <h2 className="text-center text-3xl font-bold">Comece a usar hoje</h2>
          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {STEPS.map((s) => (
              <div key={s.n} className="relative rounded-xl border border-stone-200 p-6">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-600 text-lg font-bold text-white">{s.n}</span>
                <h3 className="mt-4 font-semibold">{s.t}</h3>
                <p className="mt-2 text-sm text-stone-600">{s.d}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="bg-stone-900 py-16 text-white">
          <div className="mx-auto grid max-w-6xl gap-10 px-4 md:grid-cols-2">
            <div>
              <h2 className="text-3xl font-bold">Seguro e separado por loja</h2>
              <p className="mt-3 text-stone-300">
                Cada empresa só enxerga os próprios dados, com regra aplicada no banco. Cada usuário entra com o seu papel, e o
                estoque é um histórico de movimentos que não se apaga: toda correção vira um ajuste registrado.
              </p>
              <ul className="mt-6 space-y-2 text-sm text-stone-200">
                <li className="flex items-center gap-2"><ShieldCheck size={18} className="text-brand-500" /> Dono, gerente, vendedor, caixa e estoquista</li>
                <li className="flex items-center gap-2"><Clock size={18} className="text-brand-500" /> Histórico de cada entrada, saída e transferência</li>
              </ul>
            </div>
            <div>
              <h3 className="text-lg font-semibold">Em breve</h3>
              <p className="mt-2 text-sm text-stone-300">O que estamos construindo agora, com as lojas que testam o sistema:</p>
              <div className="mt-4 grid grid-cols-2 gap-3">
                {SOON.map((s) => (
                  <div key={s.t} className="flex items-center gap-2 rounded-lg border border-stone-700 p-3 text-sm">
                    <s.icon size={18} className="text-brand-500" /> {s.t}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section id="planos" className="mx-auto max-w-4xl px-4 py-16 text-center">
          <h2 className="text-3xl font-bold">Condição de lançamento</h2>
          <p className="mx-auto mt-3 max-w-2xl text-stone-600">
            Estamos abrindo o LigConstru para as primeiras lojas com condições especiais e implantação acompanhada. Crie a
            conta, use à vontade e fale com a gente para conhecer os planos.
          </p>
          <div className="card mx-auto mt-8 max-w-md text-left">
            <p className="text-sm font-semibold uppercase tracking-wide text-brand-700">Teste grátis</p>
            <ul className="mt-4 space-y-2 text-sm">
              {["Orçamentos ilimitados com link para o cliente", "Produtos com conversão de unidades", "Estoque em vários locais", "Clientes e obras", "Usuários com papéis diferentes"].map((i) => (
                <li key={i} className="flex items-start gap-2"><Check size={16} className="mt-0.5 shrink-0 text-green-600" /> {i}</li>
              ))}
            </ul>
            <Link href={CTA} className="btn-primary mt-6 w-full py-3 text-base">Criar conta grátis</Link>
          </div>
        </section>

        <section id="duvidas" className="bg-stone-50 py-16">
          <div className="mx-auto max-w-3xl px-4">
            <h2 className="text-center text-3xl font-bold">Dúvidas frequentes</h2>
            <div className="mt-8 space-y-3">
              {FAQ.map((f) => (
                <details key={f.q} className="card group">
                  <summary className="cursor-pointer list-none font-medium">{f.q}</summary>
                  <p className="mt-2 text-sm text-stone-600">{f.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-16 text-center">
          <h2 className="text-3xl font-bold">Seu próximo orçamento pode sair certo e em segundos</h2>
          <Link href={CTA} className="btn-primary mt-6 px-8 py-3 text-base">Começar agora <ArrowRight size={18} /></Link>
        </section>
      </main>

      <footer className="border-t border-stone-200 py-8 text-center text-sm text-stone-500">
        LigConstru · Gestão para lojas de material de construção
      </footer>
    </div>
  );
}

function QuoteMock() {
  return (
    <div className="relative" aria-hidden="true">
      <div className="card space-y-4 shadow-xl">
        <div className="flex items-center justify-between">
          <p className="font-semibold">Orçamento #128</p>
          <span className="badge bg-green-50 text-green-700">Aprovado pelo cliente</span>
        </div>
        <div className="rounded-lg bg-brand-50 p-3 text-sm text-brand-700">
          Sala 5,20 × 6,15 m = 31,98 m² + 10% de perda → <strong>17 CX</strong> (36,72 m²)
        </div>
        <ul className="divide-y divide-stone-100 text-sm">
          <li className="flex justify-between py-2"><span>17 CX · Porcelanato 60×60</span><span>R$ 2.199,46</span></li>
          <li className="flex justify-between py-2"><span>8 SC · Argamassa AC-II 20 kg</span><span>R$ 263,20</span></li>
          <li className="flex justify-between py-2"><span>0,63 M3 · Areia média</span><span>R$ 88,20</span></li>
        </ul>
        <div className="flex items-center justify-between border-t border-stone-200 pt-3">
          <span className="text-sm text-stone-500">Total</span>
          <span className="text-xl font-bold">R$ 2.550,86</span>
        </div>
        <div className="flex items-center gap-2 rounded-lg bg-green-600 px-3 py-2 text-sm font-medium text-white">
          <MessageCircle size={16} /> Enviado no WhatsApp do cliente
        </div>
      </div>
    </div>
  );
}
