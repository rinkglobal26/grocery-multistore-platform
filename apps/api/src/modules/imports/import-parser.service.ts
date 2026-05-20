import { Injectable, Logger } from '@nestjs/common';
import * as XLSX from 'xlsx';
import Papa from 'papaparse';
import type { MappedProductRow, UnitOfMeasureDto } from '@groceryos/types';

/**
 * Best-effort column matchers. Store owners send wildly different sheets —
 * "Product", "Item Name", "Description" might all mean the same field.
 * We try a list of common header names for each canonical field; reviewers
 * can override any of this in the UI.
 */
const COLUMN_GUESSES: Record<keyof MappedProductRow, string[]> = {
  name: ['name', 'product', 'product name', 'item', 'item name', 'description', 'title'],
  sku: ['sku', 'code', 'item code', 'product code', 'upc', 'barcode'],
  brand: ['brand', 'manufacturer', 'maker'],
  description: ['description', 'details', 'long description'],
  categorySlug: ['category', 'department', 'aisle', 'section'],
  unitOfMeasure: ['unit', 'uom', 'unit of measure', 'measure'],
  priceCents: ['price', 'sell price', 'retail', 'msrp', 'unit price', 'price ($)', 'price (usd)'],
  compareAtPriceCents: ['compare at', 'compare-at price', 'was', 'list price', 'original price', 'msrp'],
  initialStock: ['stock', 'qty', 'quantity', 'on hand', 'inventory'],
  lowStockThreshold: ['threshold', 'low stock', 'reorder point', 'min'],
  tags: ['tags', 'labels'],
  allergens: ['allergens', 'allergen'],
};

const UNIT_NORMALIZE: Record<string, UnitOfMeasureDto> = {
  ea: 'each', each: 'each', unit: 'each', count: 'each', ct: 'each',
  lb: 'lb', lbs: 'lb', pound: 'lb', pounds: 'lb',
  oz: 'oz', ounce: 'oz', ounces: 'oz',
  kg: 'kg', kilo: 'kg', kilogram: 'kg',
  g: 'g', gram: 'g', grams: 'g',
  pack: 'pack', package: 'pack', pkg: 'pack', bag: 'pack', box: 'pack', case: 'pack',
};

interface ParsedSheet {
  rowCount: number;
  rows: Array<{ rowIndex: number; original: Record<string, unknown>; mapped: Partial<MappedProductRow> }>;
  note?: string;
}

@Injectable()
export class ImportParserService {
  private readonly logger = new Logger(ImportParserService.name);

  /**
   * Parse an Excel or CSV file (given as a Buffer) into normalized rows.
   * We're permissive: missing fields are left undefined and surfaced in the
   * UI for the reviewer to fix; only "name" + "priceCents" are strictly
   * required at commit time.
   */
  parse(filename: string, contentType: string | undefined, body: Buffer): ParsedSheet {
    const ext = (filename.match(/\.[a-z0-9]+$/i)?.[0] ?? '').toLowerCase();
    const isCsv = ext === '.csv' || contentType?.includes('csv');
    return isCsv ? this.parseCsv(body) : this.parseExcel(body);
  }

  private parseExcel(buf: Buffer): ParsedSheet {
    const wb = XLSX.read(buf, { type: 'buffer' });
    const sheetName = wb.SheetNames[0];
    if (!sheetName) return { rowCount: 0, rows: [], note: 'Workbook has no sheets' };
    const sheet = wb.Sheets[sheetName]!;
    const json = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
      defval: '',
      raw: false, // strings, not raw types — easier to normalize uniformly
    });
    return this.shape(json, wb.SheetNames.length > 1 ? `Imported first sheet (${sheetName}). Workbook has ${wb.SheetNames.length} sheets total.` : undefined);
  }

  private parseCsv(buf: Buffer): ParsedSheet {
    const text = buf.toString('utf8');
    const out = Papa.parse<Record<string, unknown>>(text, {
      header: true,
      skipEmptyLines: 'greedy',
      transformHeader: (h) => h.trim(),
    });
    if (out.errors.length > 0) {
      this.logger.warn(`CSV parse warnings: ${out.errors.map((e) => e.message).join('; ')}`);
    }
    return this.shape(out.data, out.errors.length ? `${out.errors.length} CSV parser warning(s)` : undefined);
  }

  // ---------------------------------------------------------------------
  // Shape raw header→cell maps into our canonical MappedProductRow.
  // ---------------------------------------------------------------------
  private shape(raw: Record<string, unknown>[], note?: string): ParsedSheet {
    if (raw.length === 0) return { rowCount: 0, rows: [], note: note ?? 'No rows found' };

    // Build a header→canonical-field map from the first row's keys.
    const headers = Object.keys(raw[0]!);
    const columnMap: Partial<Record<keyof MappedProductRow, string>> = {};
    const normalizedHeaders = headers.map((h) => ({ raw: h, norm: h.toLowerCase().trim() }));
    for (const [field, guesses] of Object.entries(COLUMN_GUESSES) as [keyof MappedProductRow, string[]][]) {
      const hit = normalizedHeaders.find((h) => guesses.includes(h.norm));
      if (hit) columnMap[field] = hit.raw;
    }

    const rows = raw.map((r, i) => ({
      rowIndex: i + 1,
      original: r,
      mapped: this.applyMapping(r, columnMap),
    }));

    return {
      rowCount: rows.length,
      rows,
      note,
    };
  }

  private applyMapping(
    row: Record<string, unknown>,
    map: Partial<Record<keyof MappedProductRow, string>>,
  ): Partial<MappedProductRow> {
    const out: Partial<MappedProductRow> = {};
    const get = (field: keyof MappedProductRow) => {
      const col = map[field];
      if (!col) return undefined;
      const v = row[col];
      if (v === '' || v == null) return undefined;
      return v;
    };

    const name = get('name');
    if (name) out.name = String(name).trim();

    const sku = get('sku');
    if (sku) out.sku = String(sku).trim();

    const brand = get('brand');
    if (brand) out.brand = String(brand).trim();

    const description = get('description');
    if (description) out.description = String(description).trim();

    const category = get('categorySlug');
    if (category) out.categorySlug = String(category).toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

    const unit = get('unitOfMeasure');
    if (unit) {
      const normalized = UNIT_NORMALIZE[String(unit).toLowerCase().trim()];
      if (normalized) out.unitOfMeasure = normalized;
    }
    if (!out.unitOfMeasure) out.unitOfMeasure = 'each';

    const price = get('priceCents');
    if (price !== undefined) {
      const dollars = this.parseMoney(price);
      if (dollars !== null) out.priceCents = Math.round(dollars * 100);
    }

    const compare = get('compareAtPriceCents');
    if (compare !== undefined) {
      const dollars = this.parseMoney(compare);
      if (dollars !== null) out.compareAtPriceCents = Math.round(dollars * 100);
    }

    const stock = get('initialStock');
    if (stock !== undefined) {
      const n = Number(String(stock).replace(/[^0-9.-]/g, ''));
      if (Number.isFinite(n)) out.initialStock = Math.max(0, Math.round(n));
    }

    const threshold = get('lowStockThreshold');
    if (threshold !== undefined) {
      const n = Number(String(threshold).replace(/[^0-9.-]/g, ''));
      if (Number.isFinite(n)) out.lowStockThreshold = Math.max(0, Math.round(n));
    }

    const tags = get('tags');
    if (tags) out.tags = String(tags).split(/[,;|]/).map((s) => s.trim()).filter(Boolean);

    const allergens = get('allergens');
    if (allergens) out.allergens = String(allergens).split(/[,;|]/).map((s) => s.trim()).filter(Boolean);

    return out;
  }

  /** "$3.99" → 3.99, "3,99 EUR" → 3.99, "1,250.50" → 1250.5 */
  private parseMoney(v: unknown): number | null {
    if (typeof v === 'number') return v;
    if (typeof v !== 'string') return null;
    const cleaned = v.replace(/[^0-9.,-]/g, '').replace(/,(?=\d{3}\b)/g, ''); // strip thousand sep
    const n = Number(cleaned.replace(',', '.')); // handle "3,99" euro style
    return Number.isFinite(n) ? n : null;
  }
}
