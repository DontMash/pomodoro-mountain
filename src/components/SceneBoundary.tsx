import { Component, type ReactNode } from 'react'

/** Keeps the timer working on devices that cannot show the 3D scene. */
export class SceneBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <p className="absolute inset-x-6 top-1/4 mx-auto w-fit max-w-sm rounded-lg bg-card p-4 text-sm">
        This browser can't show the 3D terrain because WebGL is unavailable. The timer and the
        map still work.
      </p>
    )
  }
}
