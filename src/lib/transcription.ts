/** Uploads only the explicitly recorded message; returns text for review, never sends a chat reply. */
export async function requestTranscription(baseUrl: string, file: Blob | { uri: string; name: string; type: string }, signal?: AbortSignal, fetchImpl: typeof fetch = fetch): Promise<string> {
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal?.aborted) abort();
  signal?.addEventListener('abort', abort, { once: true });
  const timer = setTimeout(abort, 60000);
  try {
    const body = new FormData();
    // React Native FormData accepts a local file descriptor; browsers accept a Blob.
    if ('uri' in file) body.append('file', file as unknown as Blob);
    else body.append('file', file, file.type.includes('mp4') ? 'message.m4a' : 'message.webm');
    const response = await fetchImpl(`${baseUrl.replace(/\/$/, '')}/api/transcription`, { method: 'POST', body, signal: controller.signal });
    let result;
    try { result = await response.json(); } catch { throw new Error('Could not read the transcript. Please try again.'); }
    if (!response.ok) throw new Error(typeof result?.error === 'string' ? result.error : 'Could not transcribe your recording. Please try again.');
    if (typeof result?.text !== 'string' || !result.text.trim()) throw new Error('No speech was detected. Please try again.');
    return result.text.trim();
  } catch (error) {
    if (signal?.aborted) throw new Error('Transcription canceled.');
    if (controller.signal.aborted) throw new Error('Transcription took too long. Please try again.');
    if (error instanceof TypeError) throw new Error('Cannot reach Claro. Check your connection, then retry or type your answer.');
    throw error;
  } finally { clearTimeout(timer); signal?.removeEventListener('abort', abort); }
}
