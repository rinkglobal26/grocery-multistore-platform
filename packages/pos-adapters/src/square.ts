/**
 * Square POS adapter — stub implementation.
 * Wire up the Square SDK (`square` npm package) here for production.
 * Docs: https://developer.squareup.com/reference/square/catalog-api
 */
import type { PosAdapter, PosCredentials, PosProductRecord, PosStockRecord } from './index';

export function createSquareAdapter(creds: PosCredentials): PosAdapter {
  // TODO: const client = new Client({ accessToken: creds.accessToken, environment: ... });

  return {
    provider: 'square',

    async fetchCatalog(): Promise<PosProductRecord[]> {
      // Real impl: client.catalogApi.listCatalog(undefined, 'ITEM')
      // Map CatalogObject<Item> + CatalogObject<ItemVariation> to PosProductRecord[]
      throw new Error('Square adapter: fetchCatalog not yet implemented');
    },

    async fetchStockLevels(): Promise<PosStockRecord[]> {
      // Real impl: client.inventoryApi.batchRetrieveInventoryCounts({ locationIds, catalogObjectIds })
      throw new Error('Square adapter: fetchStockLevels not yet implemented');
    },

    async subscribeToWebhooks(webhookUrl: string): Promise<{ webhookSecret: string }> {
      // Real impl: client.webhookSubscriptionsApi.createWebhookSubscription({
      //   subscription: { eventTypes: ['inventory.count.updated', 'catalog.version.updated'], notificationUrl: webhookUrl }
      // })
      throw new Error('Square adapter: subscribeToWebhooks not yet implemented');
    },

    async pushPriceUpdate(externalId: string, priceCents: number): Promise<void> {
      // Real impl: client.catalogApi.upsertCatalogObject(...)
      throw new Error('Square adapter: pushPriceUpdate not yet implemented');
    },
  };
}
