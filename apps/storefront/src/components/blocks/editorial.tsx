interface Item { title: string; imageUrl?: string; href?: string; }
interface Content { title: string; items: Item[]; }

export function Editorial({ content }: { content: Content }) {
  return (
    <section className="max-w-6xl mx-auto px-4">
      <h2 className="font-display text-2xl mb-4">{content.title}</h2>
      <div className="grid md:grid-cols-3 gap-4">
        {content.items.map((item, i) => (
          <a key={i} href={item.href ?? '#'} className="group block rounded-brand overflow-hidden bg-surface-muted">
            <div className="aspect-[4/3] bg-surface">
              {item.imageUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={item.imageUrl} alt="" className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
              )}
            </div>
            <div className="p-3 font-medium">{item.title}</div>
          </a>
        ))}
      </div>
    </section>
  );
}
