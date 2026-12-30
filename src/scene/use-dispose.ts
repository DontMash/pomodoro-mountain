import { useEffect } from 'react'

/** Frees GPU memory once a geometry or material is no longer shown. */
export function useDispose(...resources: { dispose(): void }[]) {
  // The resources themselves are the dependencies.
  // oxlint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => () => resources.forEach((resource) => resource.dispose()), resources)
}
