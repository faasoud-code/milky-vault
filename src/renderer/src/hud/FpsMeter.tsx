// Frames per second (press F to show/hide). 60 means perfectly smooth.
export function FpsMeter({ fps }: { fps: number }) {
  return <div className={`glass fps ${fps && fps < 50 ? 'fps--low' : ''}`}>{fps || '…'} fps</div>
}
