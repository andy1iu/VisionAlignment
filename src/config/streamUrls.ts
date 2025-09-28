const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {}

export const STREAM_URLS = {
  rawMaterials: env.VITE_RAW_MATERIALS_STREAM_URL,
  line1Main: env.VITE_LINE1_MAIN_STREAM_URL,
  line1Side: env.VITE_LINE1_SIDE_STREAM_URL,
  line2Main: env.VITE_LINE2_MAIN_STREAM_URL,
  line2Side: env.VITE_LINE2_SIDE_STREAM_URL,
  finishedGoods: env.VITE_FINISHED_GOODS_STREAM_URL,
}

export type StreamKey = keyof typeof STREAM_URLS

export const getStreamUrl = (key: StreamKey): string | undefined => STREAM_URLS[key]
