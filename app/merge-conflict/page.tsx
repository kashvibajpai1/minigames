import { ArcadeCabinet } from "@/components/ArcadeCabinet.tsx";
import { GameCanvas } from "@/components/GameCanvas.tsx";

export default function MergeConflictPage() {
  return (
    <ArcadeCabinet
      title="MERGE CONFLICT!"
      blurb="Read what the code should do, then keep the version that does it."
    >
      <GameCanvas gameId="merge-conflict" />
    </ArcadeCabinet>
  );
}
