declare module 'virtual:marks' { const marks: Record<string, string>; export default marks }

/** The part of it that src/scene/thin.ts uses. */
declare module 'three/addons/libs/meshopt_simplifier.module.js' {
  export const MeshoptSimplifier: {
    supported: boolean; ready: Promise<void>
    simplifyWithAttributes(indices: Uint32Array, positions: Float32Array, positionStride: number, attributes: Float32Array, attributeStride: number, weights: number[], lock: Uint8Array | null, target: number, error: number, flags?: 'LockBorder'[]): [Uint32Array, number]
  }
}
