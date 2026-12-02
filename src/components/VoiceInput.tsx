import { useEffect, useRef, useState } from 'react';
import { AppState, Platform, Pressable, Text, View } from 'react-native';
import { AudioModule, RecordingPresets, setAudioModeAsync, useAudioRecorder, useAudioRecorderState } from 'expo-audio';
import { transcribeVoiceMessage } from '../lib/ai';
import { Button, Icon, Notice, s, theme } from './ui';

type Phase = 'idle' | 'preparing' | 'recording' | 'transcribing' | 'canceling';
const resetAudio = () => setAudioModeAsync({ allowsRecording: false }).catch(() => {});

export function VoiceInput({ disabled, onTranscript, onActiveChange }: {
  disabled: boolean; onTranscript: (text: string) => void; onActiveChange: (active: boolean) => void;
}) {
  const [phase, setPhase] = useState<Phase>('idle');
  const [error, setError] = useState('');
  const [pendingUri, setPendingUri] = useState<string | null>(null);
  const current = useRef<Phase>('idle');
  const mounted = useRef(true);
  const generation = useRef(0);
  const request = useRef<AbortController | null>(null);
  const recordingUri = useRef<string | null>(null);
  const callbacks = useRef({ onTranscript, onActiveChange });
  callbacks.current = { onTranscript, onActiveChange };
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY, status => {
    if (status.hasError && mounted.current) {
      void cancel();
      setError('Recording was interrupted. Please try again or type your answer.');
    }
  });
  const state = useAudioRecorderState(recorder, 250);

  function changePhase(value: Phase) {
    current.current = value;
    if (mounted.current) { setPhase(value); callbacks.current.onActiveChange(value !== 'idle'); }
  }
  function clearRecording() {
    if (Platform.OS === 'web' && recordingUri.current) URL.revokeObjectURL(recordingUri.current);
    recordingUri.current = null;
    if (mounted.current) setPendingUri(null);
  }
  async function cancel() {
    if (current.current === 'canceling') return;
    generation.current++;
    request.current?.abort();
    const previous = current.current;
    changePhase('canceling');
    clearRecording();
    if (mounted.current) setError('');
    // A pending permission/preparation operation finishes its own cleanup before another can start.
    if (previous === 'preparing') return;
    if (previous === 'recording') { try { await recorder.stop(); } catch {} }
    await resetAudio();
    changePhase('idle');
  }
  useEffect(() => {
    mounted.current = true;
    const subscription = AppState.addEventListener('change', next => {
      if (next === 'background' && current.current !== 'idle') void cancel();
    });
    return () => {
      mounted.current = false;
      generation.current++;
      request.current?.abort();
      callbacks.current.onActiveChange(false);
      // Explicitly stop web capture as well as disposing the native recorder via the hook.
      if (current.current === 'recording') {
        try { void recorder.stop().then(() => { if (Platform.OS === 'web' && recorder.uri) URL.revokeObjectURL(recorder.uri); }).catch(() => {}); } catch {}
      }
      clearRecording();
      void resetAudio();
      subscription.remove();
    };
  }, [recorder]);

  async function start() {
    if (disabled || current.current !== 'idle') return;
    const operation = ++generation.current;
    changePhase('preparing'); setError(''); clearRecording();
    try {
      const permission = await AudioModule.requestRecordingPermissionsAsync();
      if (!mounted.current || operation !== generation.current) return;
      if (!permission.granted) throw new Error('Microphone access is off. Allow it in your device or browser settings, or type your answer.');
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      if (!mounted.current || operation !== generation.current) { await resetAudio(); return; }
      // Let Safari choose a supported format when WebM recording isn't available.
      const options = Platform.OS === 'web' && typeof MediaRecorder !== 'undefined' && !MediaRecorder.isTypeSupported('audio/webm')
        ? { ...RecordingPresets.HIGH_QUALITY, web: { ...RecordingPresets.HIGH_QUALITY.web, mimeType: 'audio/mp4' } }
        : RecordingPresets.HIGH_QUALITY;
      await recorder.prepareToRecordAsync(options);
      if (!mounted.current || operation !== generation.current) { try { await recorder.stop(); } catch {} await resetAudio(); return; }
      recorder.record();
      changePhase('recording');
    } catch (e) {
      if (mounted.current && operation === generation.current) {
        setError(e instanceof Error && /Microphone access/.test(e.message) ? e.message : 'Could not start the microphone. Check microphone permissions or type your answer.');
        changePhase('idle');
      }
      await resetAudio();
    } finally {
      if (mounted.current && operation !== generation.current && (current.current as Phase) === 'canceling') changePhase('idle');
    }
  }

  async function transcribe(uri: string, operation: number) {
    const controller = new AbortController();
    request.current = controller;
    try {
      const text = await transcribeVoiceMessage(uri, controller.signal);
      if (mounted.current && operation === generation.current) {
        callbacks.current.onTranscript(text); clearRecording();
      }
    } catch (e) {
      if (mounted.current && operation === generation.current) setError(e instanceof Error ? e.message : 'Could not transcribe your recording. Please try again.');
    } finally {
      if (mounted.current && operation === generation.current) changePhase('idle');
    }
  }
  async function stop() {
    if (current.current !== 'recording') return;
    const operation = generation.current;
    changePhase('transcribing');
    try {
      await recorder.stop();
      await resetAudio();
      if (!mounted.current || operation !== generation.current) {
        if (Platform.OS === 'web' && recorder.uri) URL.revokeObjectURL(recorder.uri);
        return;
      }
      if (!recorder.uri) throw new Error('No recording was captured. Please try again.');
      recordingUri.current = recorder.uri; setPendingUri(recorder.uri);
      await transcribe(recorder.uri, operation);
    } catch (e) {
      if (mounted.current && operation === generation.current) {
        setError(e instanceof Error ? e.message : 'Could not finish recording. Please try again.');
        changePhase('idle');
      }
      await resetAudio();
    }
  }
  async function retry() {
    if (disabled || current.current !== 'idle' || !pendingUri) return;
    const operation = ++generation.current;
    changePhase('transcribing'); setError('');
    await transcribe(pendingUri, operation);
  }
  // Bound recording time even when there is no further user interaction.
  useEffect(() => {
    if (phase !== 'recording') return;
    const timer = setTimeout(() => void stop(), 60000);
    return () => clearTimeout(timer);
  }, [phase]);

  const seconds = Math.min(60, Math.floor(state.durationMillis / 1000));
  return <View style={{ width: '100%', maxWidth: 600, alignSelf: 'center', paddingHorizontal: 16, paddingTop: 8, gap: 8 }}>
    {phase === 'idle' ? <>
      <Pressable accessibilityRole="button" accessibilityLabel="Talk about your business" disabled={disabled} onPress={() => void start()}
        style={{ alignSelf: 'flex-start', width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22, backgroundColor: theme.soft, opacity: disabled ? 0.4 : 1 }}>
        <Icon name="mic" size={20} />
      </Pressable>
    </> : <>
      <Text accessibilityLiveRegion="polite" style={[s.label, { color: theme.teal }]}>{phase === 'recording' ? `Recording · ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')} / 1:00` : phase === 'preparing' ? 'Opening microphone…' : phase === 'canceling' ? 'Canceling…' : 'Turning your voice into text…'}</Text>
      <View style={s.row}>
        <View style={{ flex: 1 }}><Button label="Stop & transcribe" icon="stop" busy={phase !== 'recording'} onPress={() => void stop()} /></View>
        <Pressable accessibilityRole="button" accessibilityLabel="Cancel voice input" disabled={phase === 'canceling'} onPress={() => void cancel()} style={s.iconButton}><Text style={[s.label, { color: theme.ink }]}>Cancel</Text></Pressable>
      </View>
    </>}
    {!!error && <Notice error>{error}</Notice>}
    {phase === 'idle' && !!pendingUri && <View style={s.row}>
      <Button secondary label="Retry transcription" disabled={disabled} onPress={() => void retry()} />
      <Pressable accessibilityRole="button" onPress={() => void cancel()} style={s.iconButton}><Text style={s.small}>Discard</Text></Pressable>
    </View>}
  </View>;
}
