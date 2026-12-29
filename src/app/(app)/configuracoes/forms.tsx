"use client";

import { useActionState } from "react";
import { addLocation, addMember, saveCompany, savePix, saveStore, type State } from "./actions";

function Msg({ s }: { s: State }) {
  if (s.error) return <p className="text-sm text-red-700">{s.error}</p>;
  if (s.ok) return <p className="text-sm text-green-700">{s.ok}</p>;
  return null;
}

export function CompanyForm({ name, cnpj, disabled }: { name: string; cnpj: string | null; disabled: boolean }) {
  const [s, action, pending] = useActionState<State, FormData>(saveCompany, {});
  return (
    <form action={action} className="grid gap-3 md:grid-cols-3">
      <fieldset disabled={disabled} className="contents">
        <div className="md:col-span-2"><label className="label">Nome da empresa</label><input className="input" name="name" defaultValue={name} required /></div>
        <div><label className="label">CNPJ</label><input className="input" name="cnpj" inputMode="numeric" defaultValue={cnpj ?? ""} /></div>
        <div className="flex items-center gap-3 md:col-span-3"><button className="btn-primary" disabled={pending}>Salvar empresa</button><Msg s={s} /></div>
      </fieldset>
    </form>
  );
}

export function StoreForm({ store, disabled }: { store: { id: string; name: string; address: string | null; phone: string | null; cnpj: string | null }; disabled: boolean }) {
  const [s, action, pending] = useActionState<State, FormData>(saveStore, {});
  return (
    <form action={action} className="grid gap-3 md:grid-cols-4">
      <input type="hidden" name="id" value={store.id} />
      <fieldset disabled={disabled} className="contents">
        <div className="md:col-span-2"><label className="label">Nome da loja</label><input className="input" name="name" defaultValue={store.name} required /></div>
        <div><label className="label">Telefone / WhatsApp</label><input className="input" name="phone" inputMode="tel" defaultValue={store.phone ?? ""} /></div>
        <div><label className="label">CNPJ da loja</label><input className="input" name="cnpj" inputMode="numeric" defaultValue={store.cnpj ?? ""} /></div>
        <div className="md:col-span-4"><label className="label">Endereço</label><input className="input" name="address" defaultValue={store.address ?? ""} placeholder="Aparece no orçamento impresso e no link do cliente" /></div>
        <div className="flex items-center gap-3 md:col-span-4"><button className="btn-primary" disabled={pending}>Salvar loja</button><Msg s={s} /></div>
      </fieldset>
    </form>
  );
}

export function PixForm({ store, disabled }: { store: { id: string; pix_key: string | null; pix_name: string | null; pix_city: string | null }; disabled: boolean }) {
  const [s, action, pending] = useActionState<State, FormData>(savePix, {});
  return (
    <form action={action} className="grid gap-3 md:grid-cols-3">
      <fieldset disabled={disabled} className="contents">
        <input type="hidden" name="id" value={store.id} />
        <div><label className="label" htmlFor="pix_key">Chave Pix</label><input className="input" id="pix_key" name="pix_key" defaultValue={store.pix_key ?? ""} placeholder="CNPJ, e-mail, celular ou aleatória" /></div>
        <div><label className="label" htmlFor="pix_name">Nome do recebedor</label><input className="input" id="pix_name" name="pix_name" maxLength={25} defaultValue={store.pix_name ?? ""} placeholder="Se vazio, usa o nome da empresa" /></div>
        <div><label className="label" htmlFor="pix_city">Cidade</label><input className="input" id="pix_city" name="pix_city" maxLength={15} defaultValue={store.pix_city ?? ""} /></div>
        <div className="flex items-center gap-3 md:col-span-3"><button className="btn-primary" disabled={pending}>Salvar Pix</button><Msg s={s} /></div>
      </fieldset>
    </form>
  );
}

export function LocationForm({ storeId }: { storeId: string }) {
  const [s, action, pending] = useActionState<State, FormData>(addLocation, {});
  return (
    <form action={action} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="store_id" value={storeId} />
      <div><label className="label">Novo local</label><input className="input" name="name" placeholder="Ex.: Pátio" required /></div>
      <button className="btn-secondary" disabled={pending}>Adicionar local</button>
      <Msg s={s} />
    </form>
  );
}

export function MemberForm() {
  const [s, action, pending] = useActionState<State, FormData>(addMember, {});
  return (
    <form action={action} className="flex flex-wrap items-end gap-2">
      <div><label className="label">E-mail da pessoa</label><input className="input" name="email" type="email" required /></div>
      <div>
        <label className="label">Papel</label>
        <select className="input" name="role" defaultValue="vendedor">
          <option value="vendedor">Vendedor</option><option value="caixa">Caixa</option>
          <option value="estoquista">Estoquista</option><option value="gerente">Gerente</option><option value="dono">Dono</option>
        </select>
      </div>
      <button className="btn-secondary" disabled={pending}>Adicionar</button>
      <Msg s={s} />
    </form>
  );
}
