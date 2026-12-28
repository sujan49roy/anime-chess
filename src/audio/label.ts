/**
 * A pack without what was put in front of it: some places that keep files write a label of their own into the start of
 * an MP3, and then every sound lies that much further on. The book knows how long the pack itself is.
 */
export const afterLabel = (file: ArrayBuffer, long: number) => (file.byteLength > long ? file.slice(file.byteLength - long) : file)
