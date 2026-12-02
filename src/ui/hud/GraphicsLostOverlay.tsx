/**
 * Shown when the WebGL context is lost and the browser won't restore it.
 * The canvas is frozen at that point, so a reload is the only way back.
 */
export function GraphicsLostOverlay() {
  return (
    <div className="hud-text absolute inset-0 flex items-center justify-center [background:radial-gradient(circle_at_center,rgba(0,0,0,0.35),rgba(0,0,0,0.7))]">
      <div className="max-w-105 px-6 text-center">
        <div className="mb-3.5 text-[34px] font-bold leading-none tracking-[-0.01em]">
          Amsterdam fell over
        </div>
        <div className="mb-5 text-[15px] leading-normal opacity-90">
          Your graphics card dropped the scene. One reload and you're back.
        </div>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="rounded-full bg-white/90 px-5 py-2 text-[15px] font-semibold text-black hover:bg-white"
        >
          Reload
        </button>
      </div>
    </div>
  )
}
