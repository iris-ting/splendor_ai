import React, { useEffect, useState } from "react";
import {
  IconButton,
  Menu,
  MenuItem,
  ListItemText,
  Typography,
  Box,
  Divider,
  TextField,
  Button
} from "@mui/material";

import { Group, PersonRemove } from "@mui/icons-material";
import { useAuth } from "../contexts/AuthContext";
import { friendServiceClient, FriendInfo } from "../services/friendServiceClient";
import { presenceSocketService, PresenceState } from "../services/presenceSocketService";

const Friends: React.FC = () => {
  const { user, isAuthenticated } = useAuth();

  const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
  const [friends, setFriends] = useState<FriendInfo[]>([]);
  const [presence, setPresence] = useState<PresenceState[]>([]);
  const [emailInput, setEmailInput] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    if (!user) return;

    presenceSocketService.connect(user.id);

    presenceSocketService.onPresenceUpdate((list) => {
      console.log("Presence state:", list);
      setPresence(list);
    });

    return () => {
      presenceSocketService.disconnect();
    };
  }, [user]);

  const loadFriends = async () => {
    if (!user) return;
    try {
      const list = await friendServiceClient.getFriends(user.id);
      setFriends(list);
    } catch (err) {
      console.error("Error fetching friends:", err);
    }
  };

  const handleAddFriend = async () => {
    if (!emailInput.trim()) {
      setErrorMessage("Email cannot be empty");
      return;
    }
    try {
      await friendServiceClient.addFriendByEmail(user!.id, emailInput.trim());
      setEmailInput("");
      setErrorMessage("");
      await loadFriends();
      // notify other parts of the UI that the friend list changed
      try {
        window.dispatchEvent(new CustomEvent("friends:updated"));
      } catch (e) {
        // ignore in non-browser/test environments
      }
    } catch (err) {
      setErrorMessage("User not found or already added");
    }
  };

  const handleRemoveFriend = async (friendUserId: string) => {
    if (!user) return;
    try {
      await friendServiceClient.removeFriend(user.id, friendUserId);
      await loadFriends();
      // notify other parts of the UI that the friend list changed
      try {
        window.dispatchEvent(new CustomEvent("friends:updated"));
      } catch (e) {
        // ignore
      }
    } catch (err) {
      console.error("Error removing friend:", err);
    }
  };

  const handleClick = async (event: React.MouseEvent<HTMLElement>) => {
    setAnchorEl(event.currentTarget);
    if (user) await loadFriends();
  };

  const handleClose = () => {
    setAnchorEl(null);
    setEmailInput("");
    setErrorMessage("");
  };

  if (!isAuthenticated) return null;

  return (
    <>
      <IconButton data-testid="friends-button" color="inherit" onClick={handleClick} sx={{ ml: 1 }}>
        <Group />
      </IconButton>

      <Menu data-testid="friends-menu" anchorEl={anchorEl} open={Boolean(anchorEl)} onClose={handleClose} PaperProps={{ sx: { mt: 1.5, width: 360, maxHeight: 520 } }}>
        
        <Box sx={{ px: 2, py: 1.5 }}>
          <Typography variant="h6" sx={{ fontWeight: 600 }}>
            Friends
          </Typography>
        </Box>

        <Divider />

        <Box sx={{ px: 2, py: 2 }}>
          <TextField
            fullWidth
            size="small"
            label="Add friend by email"
            value={emailInput}
            onChange={(e) => setEmailInput(e.target.value)}
            error={!!errorMessage}
            helperText={errorMessage}
            inputProps={{ 'data-testid': 'friends-email-input' }}
          />
          <Button data-testid="friends-add-button" variant="contained" fullWidth sx={{ mt: 1.5 }} onClick={handleAddFriend}>
            Add Friend
          </Button>
        </Box>

        <Divider />

        {friends.length === 0 ? (
          <Box sx={{ px: 2, py: 4, textAlign: "center" }}>
            <Typography variant="body2" color="text.secondary">
              You have no friends yet.
            </Typography>
          </Box>
        ) : (
          friends.map((f) => {
            const p = presence.find((p) => p.userId === f.friendId);
            const isOnline = p?.isOnline ?? false;

            return (
              <MenuItem data-testid={`friend-item-${f.friendId}`} key={f.friendId} sx={{ py: 1.3, px: 2, borderBottom: "1px solid", borderColor: "divider" }}>
                <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                  
                  <Box
                    sx={{
                      width: 10,
                      height: 10,
                      borderRadius: "50%",
                      backgroundColor: isOnline ? "#4caf50" : "gray",
                    }}
                  />

                  <ListItemText
                    primary={f.username}
                    secondary={isOnline ? "Online" : "Offline"}
                    primaryTypographyProps={{ fontWeight: 500 }}
                    secondaryTypographyProps={{ 'data-testid': `friend-status-${f.friendId}` } as any}
                  />
                </Box>

                <IconButton data-testid={`friend-remove-${f.friendId}`} edge="end" size="small" color="error" onClick={() => handleRemoveFriend(f.friendId)}>
                  <PersonRemove fontSize="small" />
                </IconButton>
              </MenuItem>
            );
          })
        )}
      </Menu>
    </>
  );
};

export default Friends;
