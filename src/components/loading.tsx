export function PageLoading() {
  return (
    <div className="animate-pulse space-y-4" aria-busy="true" aria-label="Carregando">
      <div className="h-8 w-56 rounded bg-stone-200" />
      <div className="h-40 rounded-lg bg-stone-200" />
      <div className="h-64 rounded-lg bg-stone-200" />
    </div>
  );
}
