import { describe, expect, it } from 'vitest'
import {
  CALL_RECORDING_ACCEPT,
  CALL_RECORDING_LIMIT_LABEL,
  validateCallRecording,
} from './callRecording'

function makeFile(name: string, size: number): File {
  const file = new File(['audio'], name, { type: 'audio/mpeg' })
  Object.defineProperty(file, 'size', { value: size })
  return file
}

describe('callRecording', () => {
  it('exposes accepted extensions and size limit label', () => {
    expect(CALL_RECORDING_ACCEPT).toBe('.mp3,.wav,.flac')
    expect(CALL_RECORDING_LIMIT_LABEL).toBe('حتى 10 ميجابايت')
  })

  it('accepts null and valid mp3/wav/flac files up to 10MB', () => {
    const maxBytes = 10 * 1024 * 1024
    expect(() => validateCallRecording(null)).not.toThrow()
    expect(() => validateCallRecording(makeFile('call.mp3', 1024))).not.toThrow()
    expect(() => validateCallRecording(makeFile('call.WAV', maxBytes))).not.toThrow()
    expect(() => validateCallRecording(makeFile('call.FlAc', 512))).not.toThrow()
  })

  it('rejects files larger than 10MB or with unsupported extensions', () => {
    const errorMessage = 'اختر تسجيلاً بصيغة MP3 أو WAV أو FLAC لا يتجاوز 10 ميجابايت.'
    const overLimit = 10 * 1024 * 1024 + 1

    expect(() => validateCallRecording(makeFile('call.mp3', overLimit))).toThrow(errorMessage)
    expect(() => validateCallRecording(makeFile('call.m4a', 1024))).toThrow(errorMessage)
    expect(() => validateCallRecording(makeFile('call.ogg', 1024))).toThrow(errorMessage)
    expect(() => validateCallRecording(makeFile('call.mp3.txt', 1024))).toThrow(errorMessage)
    expect(() => validateCallRecording(makeFile('recording', 1024))).toThrow(errorMessage)
  })
})
