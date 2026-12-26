import { requireOptionalNativeModule } from 'expo';

/**
 * Voice dictation (speech-to-text) via expo-speech-recognition.
 *
 * IMPORTANT — Expo Go vs installed build:
 * expo-speech-recognition is a NATIVE module. It is NOT included in
 * Expo Go, and statically importing the package there crashes the app
 * (its JS calls requireNativeModule('ExpoSpeechRecognition') at load).
 * So we never import the package JS: we ask Expo for the native module
 * optionally. In Expo Go this returns null and the UI shows a clear
 * message; in a development / installed build (where the package and
 * its config plugin are compiled in) it returns the real module and
 * dictation works with the phone's own speech recognizer.
 */

type SpeechResultEvent = {
  isFinal?: boolean;
  results?: { transcript?: string; confidence?: number }[];
};

type SpeechErrorEvent = {
  error?: string;
  message?: string;
};

type Subscription = { remove: () => void };

interface ExpoSpeechRecognitionNativeModule {
  requestPermissionsAsync: () => Promise<{ granted: boolean; status?: string }>;
  start: (options: {
    lang: string;
    interimResults: boolean;
    continuous: boolean;
    maxAlternatives?: number;
  }) => void;
  stop: () => void;
  abort?: () => void;
  isRecognitionAvailable?: () => boolean;
  addListener: (
    event: 'start' | 'end' | 'result' | 'error',
    listener: (event: never) => void,
  ) => Subscription;
}

const nativeModule =
  requireOptionalNativeModule<ExpoSpeechRecognitionNativeModule>('ExpoSpeechRecognition');

/** True only in a build that actually contains the native module. */
export function isVoiceAvailable(): boolean {
  if (!nativeModule) return false;
  try {
    return nativeModule.isRecognitionAvailable ? nativeModule.isRecognitionAvailable() : true;
  } catch {
    return true;
  }
}

export type VoiceHandlers = {
  onTranscript: (text: string, isFinal: boolean) => void;
  onEnd: () => void;
  onError: (message: string) => void;
};

export type VoiceSession = { stop: () => void };

/**
 * Start dictation in French. Returns null (and calls onError with a
 * clear French explanation) when dictation cannot run here — notably
 * in Expo Go, where the native module is absent.
 */
export async function startDictation(handlers: VoiceHandlers): Promise<VoiceSession | null> {
  if (!nativeModule) {
    handlers.onError(
      '🎙️ La dictée vocale n’est pas disponible dans Expo Go : c’est un module natif qui demande l’appli installée (build de développement ou version des stores). Elle est déjà branchée dans le code et marchera dans cette version installée. En attendant, tu peux dicter avec le micro de ton clavier dans le champ du titre.',
    );
    return null;
  }

  let permission: { granted: boolean };
  try {
    permission = await nativeModule.requestPermissionsAsync();
  } catch (error) {
    handlers.onError(
      `🎙️ Impossible de demander l’autorisation du micro : ${error instanceof Error ? error.message : String(error)}`,
    );
    return null;
  }
  if (!permission.granted) {
    handlers.onError(
      '🎙️ Micro refusé : autorise le micro (et la reconnaissance vocale) dans les réglages du téléphone pour dicter une tâche.',
    );
    return null;
  }

  const subscriptions: Subscription[] = [];
  const cleanup = () => {
    subscriptions.forEach((s) => {
      try {
        s.remove();
      } catch {
        // already removed
      }
    });
    subscriptions.length = 0;
  };

  subscriptions.push(
    nativeModule.addListener('result', (event: SpeechResultEvent) => {
      const transcript = event.results?.[0]?.transcript?.trim();
      if (transcript) handlers.onTranscript(transcript, Boolean(event.isFinal));
    }),
    nativeModule.addListener('error', (event: SpeechErrorEvent) => {
      cleanup();
      handlers.onError(
        `🎙️ Dictée interrompue${event.error ? ` (${event.error})` : ''}${event.message ? ` : ${event.message}` : ''}. Réessaie en parlant près du micro.`,
      );
      handlers.onEnd();
    }),
    nativeModule.addListener('end', () => {
      cleanup();
      handlers.onEnd();
    }),
  );

  try {
    nativeModule.start({
      lang: 'fr-FR',
      interimResults: true,
      continuous: false,
      maxAlternatives: 1,
    });
  } catch (error) {
    cleanup();
    handlers.onError(
      `🎙️ Impossible de démarrer la dictée : ${error instanceof Error ? error.message : String(error)}`,
    );
    return null;
  }

  return {
    stop: () => {
      try {
        nativeModule.stop();
      } catch {
        cleanup();
        handlers.onEnd();
      }
    },
  };
}
