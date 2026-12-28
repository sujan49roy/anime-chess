import marks from 'virtual:marks'

/** The address of a file in the public folder, with the mark of what it holds, so that the browser can keep it until it changes. */
export function file(path: string) {
  const mark = marks[path] ?? marks[path.replace(/\.json$/, '.glb')] ?? marks[path.replace(/\.json$/, '.bin')]
  return `${import.meta.env.BASE_URL}${path}${mark ? `?v=${mark}` : ''}`
}
/** The name under which a model is served. Some hosts will not serve .glb or .bin files: a build with VITE_MODELS=json reads them as base64 JSON instead (npm run build:preview). */
export const packed = import.meta.env.VITE_MODELS === 'json'
export const model = (path: string) => file(packed ? path.replace(/\.(glb|bin)$/, '.json') : path)
/** Every file whose name begins like this. */
export const filesIn = (...from: string[]) => Object.keys(marks).filter((n) => from.some((f) => n.startsWith(f)))
