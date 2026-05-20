import { NextResponse } from 'next/server';

const COLORS = {
  produce: ['#edf7ed', '#247a48'],
  bakery: ['#fff4df', '#a05a17'],
  seafood: ['#e8f3ff', '#2864a6'],
  dairy: ['#f5f1ff', '#7253a4'],
  pantry: ['#f7f2e8', '#7a5b2e'],
  beverages: ['#e8f7f5', '#0f766e'],
  default: ['#f5f6f1', '#247a48'],
};

export function GET(_request: Request, { params }: { params: { path: string[] } }) {
  const filename = params.path.at(-1) ?? 'groceryos';
  const name = filename.replace(/\.[^.]+$/, '').replaceAll('-', ' ');
  const key = Object.keys(COLORS).find((candidate) => filename.includes(candidate)) ?? 'default';
  const [background, accent] = COLORS[key as keyof typeof COLORS];

  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 900" role="img" aria-label="${escapeXml(name)}">
      <rect width="1200" height="900" fill="${background}" />
      <circle cx="1010" cy="160" r="170" fill="${accent}" opacity="0.12" />
      <circle cx="150" cy="760" r="220" fill="${accent}" opacity="0.10" />
      <rect x="120" y="120" width="960" height="660" rx="28" fill="#ffffff" opacity="0.78" />
      <text x="600" y="410" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="60" font-weight="800" fill="${accent}">
        Green Mart
      </text>
      <text x="600" y="492" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="42" fill="#28342d">
        ${escapeXml(titleCase(name))}
      </text>
    </svg>
  `.trim();

  return new NextResponse(svg, {
    headers: {
      'content-type': 'image/svg+xml; charset=utf-8',
      'cache-control': 'public, max-age=31536000, immutable',
    },
  });
}

function titleCase(value: string) {
  return value.replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function escapeXml(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}
