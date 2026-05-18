import { sf } from '@/lib/api';
import { Hero } from '@/components/blocks/hero';
import { CategoryTiles } from '@/components/blocks/category-tiles';
import { FeaturedCollection } from '@/components/blocks/featured-collection';
import { Editorial } from '@/components/blocks/editorial';

export default async function HomePage() {
  const home = await sf.home();

  return (
    <div className="space-y-12">
      {home.blocks.map((block) => {
        switch (block.kind) {
          case 'hero':
            return <Hero key={block.id} content={block.content as any} />;
          case 'category_tiles':
            return <CategoryTiles key={block.id} content={block.content as any} />;
          case 'featured_collection':
            return <FeaturedCollection key={block.id} content={block.content as any} />;
          case 'editorial':
            return <Editorial key={block.id} content={block.content as any} />;
          default:
            return null;
        }
      })}
    </div>
  );
}
