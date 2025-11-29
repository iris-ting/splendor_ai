import React, { useState } from "react";
import { Box, Typography, TextField, Button } from "@mui/material";

interface SpectatorChatProps {
  messages: { sender: string; message: string; timestamp: number }[];
  onSend: (msg: string) => void;
  selfName: string;
}

const SpectatorChat: React.FC<SpectatorChatProps> = ({
  messages,
  onSend,
  selfName: _selfName
}) => {
  const [text, setText] = useState("");

  const send = () => {
    if (!text.trim()) return;
    onSend(text.trim());
    setText("");
  };

  return (
    <Box
      sx={{
        position: "absolute",
        bottom: 10,
        left: 10,
        width: 260,
        bgcolor: "rgba(0,0,0,0.65)",
        borderRadius: 2,
        p: 1,
        color: "white",
        display: "flex",
        flexDirection: "column",
        gap: 1
      }}
    >
      <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
        Spectator Chat
      </Typography>

      <Box
        sx={{
          height: 150,
          overflowY: "auto",
          bgcolor: "rgba(255,255,255,0.1)",
          p: 1,
          borderRadius: 1
        }}
      >
        {messages.map((m, i) => (
          <Typography key={i} sx={{ fontSize: "0.8rem" }}>
            <b>{m.sender}:</b> {m.message}
          </Typography>
        ))}
      </Box>

      <Box sx={{ display: "flex", gap: 1 }}>
        <TextField
          size="small"
          variant="outlined"
          placeholder="Type..."
          value={text}
          onChange={(e) => setText(e.target.value)}
          sx={{
            bgcolor: "white",
            borderRadius: 1,
            flex: 1
          }}
        />
        <Button variant="contained" size="small" onClick={send}>
          Send
        </Button>
      </Box>
    </Box>
  );
};

export default SpectatorChat;
