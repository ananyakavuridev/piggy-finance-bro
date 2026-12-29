import { initializeApp, getApps, getApp } from "firebase/app";
import { getFunctions, httpsCallable, connectFunctionsEmulator } from "firebase/functions";

const firebaseEnv = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

export function isAiConfigured() {
  return Boolean(
    firebaseEnv.apiKey &&
    firebaseEnv.authDomain &&
    firebaseEnv.projectId &&
    firebaseEnv.storageBucket &&
    firebaseEnv.appId &&
    firebaseEnv.messagingSenderId,
  );
}

function getConfiguredFunctions() {
  if (!isAiConfigured()) {
    throw new Error("AI is not configured. Add the VITE_FIREBASE_* variables and deploy or start Firebase Functions.");
  }
  const app = getApps().length === 0 ? initializeApp(firebaseEnv) : getApp();
  const functions = getFunctions(app);
  if (import.meta.env.VITE_USE_FIREBASE_EMULATOR === "true") {
    connectFunctionsEmulator(functions, "127.0.0.1", 5085);
  }
  return functions;
}

function readableCallableError(error) {
  const message = error?.message || "The AI service returned an unknown error.";
  if (error?.code === "functions/failed-precondition") {
    return new Error("The server is missing OPENAI_API_KEY. Configure the Firebase Functions secret.");
  }
  if (error?.code === "functions/unavailable") {
    return new Error("The AI service is unreachable. Check the Firebase Functions deployment or emulator.");
  }
  if (error?.code === "functions/deadline-exceeded") {
    return new Error("The AI service took too long to respond. Please retry.");
  }
  return new Error(message.replace(/^Firebase: /, ""));
}

export async function fetchPiggyLetter(activePiggy, factSheet) {
  if (!activePiggy) throw new Error("Choose a savings goal before generating a Piggy Letter.");
  try {
    const callable = httpsCallable(getConfiguredFunctions(), "generatePiggyLetter");
    const result = await callable({ piggy: activePiggy, factSheet });
    if (!result?.data?.letter) throw new Error("The AI service returned an empty letter.");
    return result.data;
  } catch (error) {
    throw readableCallableError(error);
  }
}

export async function askPiggyAnything(activePiggy, promptString, history = []) {
  const prompt = String(promptString || "").trim();
  if (!activePiggy) throw new Error("Choose a savings goal before asking Piggy.");
  if (!prompt) throw new Error("Enter a question before sending.");
  try {
    const callable = httpsCallable(getConfiguredFunctions(), "askPiggyAnything");
    const result = await callable({
      piggy: activePiggy,
      prompt,
      history: history.slice(-10).map((message) => ({
        role: message.role === "user" ? "user" : "assistant",
        content: String(message.text || message.content || "").slice(0, 1500),
      })),
    });
    if (!result?.data?.answer) throw new Error("The AI service returned an empty response.");
    return result.data;
  } catch (error) {
    throw readableCallableError(error);
  }
}