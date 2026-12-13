// Placeholder in the shape of an admin page while it loads.
export default function Loading() {
  const b = "rounded-lg bg-gray-100 motion-safe:animate-pulse";
  return (
    <main role="status" aria-label="Loading" className="space-y-8">
      <div className={`${b} h-8 w-48`} />
      <div className={`${b} h-44`} />
      <div className="space-y-2">{[0, 1, 2, 3, 4].map((i) => <div key={i} className={`${b} h-12`} />)}</div>
    </main>
  );
}
