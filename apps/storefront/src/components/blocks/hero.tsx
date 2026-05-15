import Link from 'next/link';

interface HeroContent {
  headline: string;
  subhead?: string;
  ctaLabel?: string;
  ctaHref?: string;
  imageUrl?: string;
}

export function Hero({ content }: { content: HeroContent }) {
  return (
    <section className="max-w-6xl mx-auto px-4">
      <div className="grid md:grid-cols-2 gap-6 items-center rounded-brand overflow-hidden bg-surface-muted">
        <div className="p-8 md:p-12 space-y-4">
          <h1 className="font-display text-4xl md:text-5xl leading-tight">{content.headline}</h1>
          {content.subhead && <p className="text-surface-fg/70">{content.subhead}</p>}
          {content.ctaLabel && content.ctaHref && (
            <Link
              href={content.ctaHref}
              className="inline-block px-5 py-3 bg-primary text-primary-fg rounded-brand"
            >
              {content.ctaLabel}
            </Link>
          )}
        </div>
        <div className="aspect-[4/3] md:aspect-auto md:h-full bg-surface">
          {content.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={content.imageUrl} alt="" className="w-full h-full object-cover" />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-primary/10 to-accent/10" />
          )}
        </div>
      </div>
    </section>
  );
}
