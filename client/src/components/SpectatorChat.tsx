import React, { useState } from "react";
import { Box, Typography, Button } from "@mui/material";

interface SpectatorChatProps {
  messages: { sender: string; message: string; timestamp: number }[];
  onSend: (msg: string) => void;
  guestName: string;
}

const SpectatorChat: React.FC<SpectatorChatProps> = ({
  messages,
  onSend,
  guestName
}) => {
  const [text, setText] = useState("");

  // child: 處理輸入與 Enter，呼 onSend(text)
  const send = () => {
    if (!text.trim()) return;
    onSend(text.trim()); // 不要在 child 呼 socket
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

      <Typography variant="caption" sx={{ color: "rgba(255,255,255,0.75)" }}>
        {guestName ? `You are: ${guestName}` : "Enter a name to join and send messages"}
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
        {messages.map((m) => (
          <Typography key={`${m.timestamp}-${m.sender}`} sx={{ fontSize: "0.8rem" }}>
            <b>{m.sender}:</b> {m.message}
            <span style={{ marginLeft: 8, color: "rgba(255,255,255,0.7)", fontSize: "0.7rem" }}>
              {new Date(m.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
            </span>
          </Typography>
        ))}
      </Box>

      <Box sx={{ display: "flex", gap: 1, flexWrap: "nowrap" }}>
        <input
          aria-label="spectator-message"
          placeholder={guestName ? "Type..." : "Enter name to enable send"}
          value={text}
          onChange={(e: React.ChangeEvent<HTMLInputElement>) => setText(e.target.value)}
          onKeyDown={(e: React.KeyboardEvent<HTMLInputElement>) => {
            if (e.key === "Enter") send();
          }}
          disabled={!guestName}
          style={{
            backgroundColor: "white",
            borderRadius: 8,
            padding: "6px 10px",
            flex: 1,
            minWidth: 0,
            border: "none",
            outline: "none",
            boxSizing: "border-box",
          }}
        />
        <Button variant="contained" size="small" onClick={send} disabled={!guestName || !text.trim()}>
          Send
        </Button>
      </Box>
    </Box>
  );
};

export default SpectatorChat;
