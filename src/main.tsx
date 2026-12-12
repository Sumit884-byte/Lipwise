import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { App } from "@/App";
import { engine } from "@/engine";
import "./index.css";

document.documentElement.classList.add("dark");
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <TooltipProvider delayDuration={300}>
      <App />
      <Toaster richColors position="top-center" />
    </TooltipProvider>
  </StrictMode>,
);

// Test hook: ?debug exposes the analysis so recorded audio can be fed in without a mic.
if (new URLSearchParams(location.search).has("debug")) {
  Object.assign(window, {
    lipwiseDebug: {
      engine,
      avatar: () => engine.avatar3d,
      state: () => engine.debugState(),
      loadModel: () => engine.loadSpeechModel(),
      judge: (pcm: number[], w: string) => engine.judge.judge(Float32Array.from(pcm), w),
      attempt: async (pcm: number[], w: string) => {
        engine.setWord(w);
        const a = await engine.analyze(w, Float32Array.from(pcm), []);
        engine.finish(a);
        return { verdict: a.fb.verdict, headline: a.fb.headline, heard: a.audio?.heard, margin: a.audio?.margin };
      },
    },
  });
}
