// Esqueleto mientras baja el chunk de una pantalla. Lleva data-launch-pending: en
// el arranque en frío el splash espera a que desaparezca (ver index.html), así no
// se ve un esqueleto entre el splash y la pantalla real.
export default function RouteFallback() {
  return (
    <div
      data-launch-pending="true"
      className="mx-auto flex min-h-[60vh] w-full max-w-[620px] flex-col bg-app px-7 pt-6"
      aria-hidden="true"
    >
      <div className="animate-pulse">
        <div className="flex items-center justify-between">
          <div className="rounded-pill bg-surface-alt" style={{ width: 136, height: 14 }} />
          <div className="rounded-full bg-surface-alt" style={{ width: 36, height: 36 }} />
        </div>
        <div className="mt-8 space-y-2">
          <div className="rounded-pill bg-surface-alt" style={{ width: '68%', height: 28 }} />
          <div className="rounded-pill bg-surface-alt" style={{ width: '44%', height: 28 }} />
        </div>
        <div className="card mt-8 space-y-3 p-4">
          <div className="rounded-pill bg-surface-alt" style={{ width: '42%', height: 12 }} />
          <div className="rounded-pill bg-surface-alt" style={{ width: '74%', height: 14 }} />
        </div>
      </div>
    </div>
  )
}
