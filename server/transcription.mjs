import { ApiError } from './api-error.mjs';

export const MAX_AUDIO_BYTES = 2 * 1024 * 1024;
const formats = { 'audio/mp4': 'm4a', 'audio/m4a': 'm4a', 'audio/x-m4a': 'm4a', 'audio/webm': 'webm', 'audio/ogg': 'ogg', 'audio/wav': 'wav', 'audio/mpeg': 'mp3' };

export function validateRecording(file) {
  if (!(file instanceof Blob) || !file.size) throw new ApiError(400, 'Record a message before transcribing.');
  if (file.size > MAX_AUDIO_BYTES) throw new ApiError(413, 'That recording is too large. Try a shorter message.');
  const extension = formats[file.type.split(';')[0].toLowerCase()];
  if (!extension) throw new ApiError(415, 'This recording format is not supported. Please try again.');
  return extension;
}

/** Audio is forwarded in memory; neither recordings nor transcripts are written to the database. */
export async function transcribeRecording(file, {
  key = process.env.OPENAI_API_KEY?.trim(), model = process.env.OPENAI_TRANSCRIPTION_MODEL?.trim() || 'gpt-transcribe',
  fetchImpl = fetch, signal,
} = {}) {
  const extension = validateRecording(file);
  if (!key) throw new ApiError(503, 'Voice input is not connected yet. You can still type your answer.');
  const body = new FormData();
  body.append('file', file, `message.${extension}`);
  body.append('model', model);
  const timeout = AbortSignal.timeout(45000);
  let response;
  try {
    response = await fetchImpl('https://api.openai.com/v1/audio/transcriptions', {
      method: 'POST', headers: { Authorization: `Bearer ${key}` }, body,
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
  } catch {
    throw new ApiError(502, 'Could not transcribe your recording. Try again or type your answer.');
  }
  if (response.status === 429) throw new ApiError(429, 'Voice input is busy right now. Please try again shortly.');
  if ([401, 403].includes(response.status)) throw new ApiError(503, 'Voice input is unavailable. You can still type your answer.');
  if (!response.ok) throw new ApiError(502, 'Could not transcribe your recording. Try again or type your answer.');
  let result;
  try { result = await response.json(); } catch { throw new ApiError(502, 'Could not read the transcript. Please try again.'); }
  if (typeof result?.text !== 'string' || !result.text.trim()) throw new ApiError(422, 'No speech was detected. Please try again or type your answer.');
  return { text: result.text.trim() };
}
