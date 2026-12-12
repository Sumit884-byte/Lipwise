import { ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { LottieIcon } from "@/components/lottie-icon";
import { WatchPanel } from "@/components/watch-panel";
import { YouPanel } from "@/components/you-panel";

export function App() {
  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-20 border-b bg-background/80 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center gap-6 px-6 py-3">
          <a href="./" className="flex items-center gap-2 text-lg font-bold tracking-tight">
            <LottieIcon name="lips" size={30} play="auto" /> Lipwise
          </a>
          <nav className="flex gap-4 text-sm">
            <a href="./" aria-current="page" className="font-medium text-foreground">Practice</a>
            <a href="./riskcheck.html" className="text-muted-foreground hover:text-foreground">Risk check</a>
          </nav>
          <Badge variant="outline" className="ml-auto gap-1.5 text-muted-foreground">
            <ShieldCheck className="size-3.5 text-success" /> Runs on your device
          </Badge>
        </div>
      </header>
      <main className="mx-auto grid max-w-7xl gap-6 px-6 py-6 lg:grid-cols-2">
        <WatchPanel />
        <YouPanel />
      </main>
      <footer className="mx-auto max-w-7xl px-6 pb-8 text-xs text-muted-foreground">
        Voices: Kokoro-82M (Apache-2.0). Animated emoji: Noto Emoji animations by Google (CC BY 4.0). Speech model: wav2vec2 espeak (Apache-2.0). Face tracking: MediaPipe. Avatars: see the credit under the avatar.
      </footer>
    </div>
  );
}
