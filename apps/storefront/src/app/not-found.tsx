export default function NotFound() {
  return (
    <div className="max-w-2xl mx-auto px-4 py-24 text-center space-y-4">
      <h1 className="font-display text-4xl">Not here.</h1>
      <p className="text-surface-fg/70">The page you tried to load isn&apos;t available.</p>
      <a href="/" className="inline-block px-4 py-2 rounded-brand bg-primary text-primary-fg">Back to home</a>
    </div>
  );
}
