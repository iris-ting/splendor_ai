import React, { useEffect, useState, useRef } from "react";
import { useParams } from "react-router-dom";
import { Box, Typography, Dialog, DialogTitle, DialogContent, DialogActions, TextField, Button } from "@mui/material";
import { useNavigate } from "react-router-dom";
import { GameState } from "../../../shared/types/game";

import { Game } from "../../../shared/types/game";
import { gameService } from "../services/gameService";
import { socketService } from "../services/socketService";

import GameBoard from "../components/GameBoard";
import PlayerArea from "../components/PlayerArea";
import SpectatorChat from "../components/SpectatorChat";

const SpectatePage: React.FC = () => {
  const { gameId } = useParams<{ gameId: string }>();
  const [game, setGame] = useState<Game | null>(null);
  const navigate = useNavigate();

  // chat logs
  const [chatMessages, setChatMessages] = useState<
    { sender: string; message: string; timestamp: number }[]
  >([]);

  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const [guestName, setGuestName] = useState<string>('');
  const [joinedAsSpectator, setJoinedAsSpectator] = useState<boolean>(false);

  // scroll to bottom whenever messages update
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatMessages]);

  useEffect(() => {
    if (!gameId) return;

    // load initial game data
    gameService.getGame(gameId).then(setGame);

    socketService.connect();

    // register handlers (do NOT auto-join here)
    socketService.onSpectatorHistory((history) => {
      setChatMessages(history.map(h => ({ sender: h.sender, message: h.message, timestamp: h.timestamp })));
    });

    socketService.onGameStateUpdate((updatedGame) => {
      setGame(updatedGame);
      // spectator auto leave
      if (updatedGame.state === GameState.FINISHED) {
        navigate("/");
      }
    });

    // live chat messages
    socketService.onSpectatorChat((chat) => {
      setChatMessages((prev) => [...prev, chat]);
    });

    return () => {
      socketService.disconnect();
    };
  }, [gameId]);

  const handleJoinAsSpectator = () => {
    if (!gameId) return;
    const name = guestName.trim();
    if (!name) {
      // show a quick client-side guard
      console.warn('Please enter a display name to join as spectator');
      return;
    }

    // ensure the history handler is active, then join
    socketService.joinSpectator(gameId);
    // mark joined immediately so UI updates (history will arrive via handler)
    setJoinedAsSpectator(true);
  };

  const handleCancelWatch = () => {
    navigate("/"); // go back to lobby
  };

  // parent: 驗證 + 呼 socket + 更新狀態（可選 optimistic）
  const handleSendFromChild = (text: string) => {
    if (!gameId) return;
    const name = guestName.trim();
    if (!name) return;

    // real send
    socketService.sendSpectatorChat(gameId, name, text);
  };

  if (!game) {
    return (
      <Typography sx={{ mt: 4, textAlign: "center" }}>
        Loading game…
      </Typography>
    );
  }

  return (
    <div>
      {/* Dialog prompts for guest name (shown immediately when arriving from lobby) */}
      <Dialog open={!joinedAsSpectator} onClose={handleCancelWatch}>
        <DialogTitle>Enter display name to watch</DialogTitle>
        <DialogContent>
          <TextField
            autoFocus
            margin="dense"
            label="Display name"
            fullWidth
            value={guestName}
            onChange={(e) => setGuestName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && guestName.trim()) handleJoinAsSpectator();
            }}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={handleCancelWatch}>Cancel</Button>
          <Button onClick={handleJoinAsSpectator} disabled={!guestName.trim()} variant="contained">
            Watch
          </Button>
        </DialogActions>
      </Dialog>

      {/* Spectator chat + board UI */}
      <SpectatorChat
        messages={chatMessages}
        guestName={guestName}
        onSend={handleSendFromChild}
      />
      {/* Game board */}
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
      {/* Players */}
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
      <div ref={chatEndRef} />
    </div>
  );
};

export default SpectatePage;
