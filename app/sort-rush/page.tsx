import { ArcadeCabinet } from "@/components/ArcadeCabinet.tsx";
import { GameCanvas } from "@/components/GameCanvas.tsx";

export default function SortRushPage() {
  return (
    <ArcadeCabinet
      title="SORT RUSH"
      blurb="Sort a row of face-down crates in fewer moves than the computer sorting its own."
    >
      <GameCanvas gameId="sort-rush" />
    </ArcadeCabinet>
  );
}
