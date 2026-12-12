export const CALL_RECORDING_ACCEPT = '.mp3,.wav,.flac'
export const CALL_RECORDING_LIMIT_LABEL = 'حتى 10 ميجابايت'

export function validateCallRecording(file: File | null) {
  if (file && (file.size > 10 * 1024 * 1024 || !/\.(mp3|wav|flac)$/i.test(file.name))) {
    throw new Error('اختر تسجيلاً بصيغة MP3 أو WAV أو FLAC لا يتجاوز 10 ميجابايت.')
  }
}
