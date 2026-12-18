import { ArcadeCabinet } from "@/components/ArcadeCabinet.tsx";
import { GameCanvas } from "@/components/GameCanvas.tsx";

export default function BigORacePage() {
  return (
    <ArcadeCabinet
      title="BIG-O RACE"
      blurb="Two methods race over n items. Guess which one finishes first, then watch it run."
    >
      <GameCanvas gameId="big-o-race" />
    </ArcadeCabinet>
  );
}
