// src/pages/GameRoom.jsx
import { useParams } from "react-router-dom";
import OfflineAIGameRoom from "./OfflineAIGameRoom";
import OnlineGameRoom from "./OnlineGameRoom";

export default function GameRoom() {
  const { roomId } = useParams(); // "offline" | "ai" | <id>

  if (roomId === "offline" || roomId === "ai") {
    return <OfflineAIGameRoom isVsAI={roomId === "ai"} />;
  }
  return <OnlineGameRoom roomId={roomId} />;
}
