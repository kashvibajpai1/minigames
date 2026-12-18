import { ArcadeCabinet } from "@/components/ArcadeCabinet.tsx";
import { GameCanvas } from "@/components/GameCanvas.tsx";

export default function CacheMoneyPage() {
  return (
    <ArcadeCabinet
      title="CACHE MONEY"
      blurb="Keep the right blocks in your three cache lines before the program asks for them."
    >
      <GameCanvas gameId="cache-money" />
    </ArcadeCabinet>
  );
}
