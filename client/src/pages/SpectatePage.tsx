import React, { useEffect, useState, useRef } from "react";
import { useParams } from "react-router-dom";
import { Box, Typography, Paper } from "@mui/material";
import { useNavigate } from "react-router-dom";
import { GameState } from "../../../shared/types/game";


import { Game } from "../../../shared/types/game";
import { gameService } from "../services/gameService";
import { socketService } from "../services/socketService";

import GameBoard from "../components/GameBoard";
import PlayerArea from "../components/PlayerArea";

const SpectatePage: React.FC = () => {
  const { gameId } = useParams<{ gameId: string }>();
  const [game, setGame] = useState<Game | null>(null);
  const navigate = useNavigate();

  // chat logs
  const [chatMessages, setChatMessages] = useState<
    { sender: string; message: string; timestamp: number }[]
  >([]);

  const [chatInput, setChatInput] = useState("");
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  // scroll to bottom whenever messages update
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatMessages]);

  useEffect(() => {
    if (!gameId) return;

    // load initial game data
    gameService.getGame(gameId).then(setGame);

    socketService.connect();

    // ensure join AFTER connect
    socketService.onConnect(() => {
      socketService.joinSpectator(gameId);
      // request/listen for history sent by server on join
      socketService.onSpectatorHistory((history) => {
        // history is array of { sender, message, timestamp }
        setChatMessages(history.map(h => ({ sender: h.sender, message: h.message, timestamp: h.timestamp })));
      });
    });

    socketService.onGameStateUpdate((updatedGame) => {
      setGame(updatedGame);
      // spectator auto leave
      if (updatedGame.state === GameState.FINISHED) {
        navigate("/");
      }
    });

    // listen chat
    socketService.onSpectatorChat((chat) => {
      setChatMessages((prev) => [...prev, chat]);
    });

    return () => {
      socketService.disconnect();
    };
  }, [gameId]);

  // send chat by enter
  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && chatInput.trim() !== "") {
      socketService.sendSpectatorChat(gameId!, "spectator", chatInput.trim());
      setChatInput("");
    }
  };

  if (!game) {
    return (
      <Typography sx={{ mt: 4, textAlign: "center" }}>
        Loading game…
      </Typography>
    );
  }

  return (
    <Box sx={{ p: 2, position: "relative" }}>
      {/* CHAT BOX (left bottom) */}
      <Paper
        sx={{
          position: "fixed",
          left: 16,
          bottom: 16,
          width: 280,
          maxHeight: 260,
          display: "flex",
          flexDirection: "column",
          bgcolor: "rgba(0,0,0,0.6)",
          border: "1px solid rgba(255,255,255,0.2)",
          borderRadius: 2,
          p: 1,
          backdropFilter: "blur(6px)",
        }}
      >
        <Typography sx={{ color: "gold", fontWeight: "bold", mb: 1 }}>
          👀 Spectator Chat
        </Typography>

        {/* messages window */}
        <Box
          sx={{
            flex: 1,
            overflowY: "auto",
            pr: 1,
            mb: 1,
          }}
        >
          {chatMessages.map((msg, idx) => (
            <Typography
              key={idx}
              sx={{ color: "white", fontSize: "0.8rem", mb: 0.5 }}
            >
              {msg.message}
            </Typography>
          ))}
          <div ref={chatEndRef} />
        </Box>

        {/* input (ONLY spectators can type) */}
        <input
          placeholder="Type message… (Enter to send)"
          value={chatInput}
          onChange={(e) => setChatInput(e.target.value)}
          onKeyDown={handleKeyDown}
          style={{
            width: "100%",
            padding: "6px 8px",
            borderRadius: "6px",
            border: "1px solid #555",
            background: "rgba(0,0,0,0.3)",
            color: "white",
            outline: "none",
          }}
        />
      </Paper>

      <Typography
        variant="h4"
        sx={{ textAlign: "center", mb: 2, fontWeight: "bold", color: "white" }}
      >
        Spectating Game {gameId}
      </Typography>

      {/* GAME BOARD */}
      <GameBoard
        board={game.board}
        gameState={game.state}
        onCardAction={() => {}}
        selectedTokens={{}}
        onTokenSelectionChange={() => {}}
        isCurrentPlayerTurn={false}
        onEndGame={() => {}}
        isSpectator={true}
      />

      {/* PLAYERS */}
      <Box
        sx={{
          mt: 3,
          display: "flex",
          flexDirection: "column",
          gap: 2,
          width: "100%",
        }}
      >
        {game.players.map((player) => (
          <PlayerArea
            key={player.id}
            player={player}
            isCurrentPlayer={false}
            onPurchaseReservedCard={undefined}
          />
        ))}
      </Box>
    </Box>
  );
};

export default SpectatePage;
