export interface Unit {
  id: string;
  code: string;
  name: string;
  kind: "contagem" | "linear" | "area" | "volume" | "massa";
}

export interface ProductUnitRow {
  id: string;
  unit_id: string;
  factor: number;
  allow_fraction: boolean;
  sellable: boolean;
  units: { code: string; name: string };
}

export interface Product {
  id: string;
  sku: string;
  ean: string | null;
  name: string;
  brand: string | null;
  ncm: string | null;
  cest: string | null;
  base_unit_id: string;
  sale_price: number;
  cost_price: number;
  loss_pct: number;
  min_stock: number;
  active: boolean;
  base_unit?: { code: string; name: string; kind: Unit["kind"] };
  product_units?: ProductUnitRow[];
}

export interface Location {
  id: string;
  name: string;
  store_id: string;
}
