/**
 * Clover POS adapter — stub implementation.
 * Docs: https://docs.clover.com/docs/inventory-api
 */
import type { PosAdapter, PosCredentials, PosProductRecord, PosStockRecord } from './index';

export function createCloverAdapter(creds: PosCredentials): PosAdapter {
  return {
    provider: 'clover',
    async fetchCatalog(): Promise<PosProductRecord[]> {
      throw new Error('Clover adapter: fetchCatalog not yet implemented');
    },
    async fetchStockLevels(): Promise<PosStockRecord[]> {
      throw new Error('Clover adapter: fetchStockLevels not yet implemented');
    },
    async subscribeToWebhooks(webhookUrl: string): Promise<{ webhookSecret: string }> {
      throw new Error('Clover adapter: subscribeToWebhooks not yet implemented');
    },
  };
}
