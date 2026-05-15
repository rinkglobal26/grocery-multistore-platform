/**
 * POS adapter interface. Each supported POS implements PosAdapter.
 * The API's pos-sync worker calls these methods uniformly.
 */

export interface PosProductRecord {
  externalId: string;
  sku: string;
  name: string;
  brand?: string;
  description?: string;
  priceCents: number;
  unitOfMeasure?: 'each' | 'lb' | 'oz' | 'kg' | 'g' | 'pack';
}

export interface PosStockRecord {
  externalId: string;
  sku: string;
  quantityOnHand: number;
  locationId?: string;
}

export interface PosAdapter {
  readonly provider: 'square' | 'clover' | 'lightspeed';
  fetchCatalog(): Promise<PosProductRecord[]>;
  fetchStockLevels(): Promise<PosStockRecord[]>;
  subscribeToWebhooks(webhookUrl: string): Promise<{ webhookSecret: string }>;
  pushPriceUpdate?(externalId: string, priceCents: number): Promise<void>;
}

export interface PosCredentials {
  accessToken: string;
  refreshToken?: string;
  merchantId?: string;
  environment?: 'production' | 'sandbox';
}

export type PosAdapterFactory = (creds: PosCredentials) => PosAdapter;

export { createSquareAdapter } from './square';
export { createCloverAdapter } from './clover';
