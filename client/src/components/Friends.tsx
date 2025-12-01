import React, { useState } from "react";
import { IconButton, Menu, MenuItem, ListItemText, Typography, Box, Divider, TextField, Button } from "@mui/material";
import { Group } from "@mui/icons-material";
import { useAuth } from "../contexts/AuthContext";
import { friendServiceClient, FriendInfo } from "../services/friendServiceClient";
import { userServiceClient } from "../services/userServiceClient";
import { User } from "../../../shared/types/user";
import { Delete } from "@mui/icons-material";

const Friends: React.FC = () => {
  const { user, isAuthenticated } = useAuth();

  const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
  const [friends, setFriends] = useState<FriendInfo[]>([]);
  const [emailInput, setEmailInput] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

  // All user list state (testing)
  const [allUsers, setAllUsers] = useState<User[]>([]);

  const loadAllUsers = async () => {
    try {
      const list = await userServiceClient.getAllUsers();
      setAllUsers(list);
    } catch (err) {
      console.error("Error loading all users:", err);
    }
  };

  // 開啟視窗
  const handleClick = async (event: React.MouseEvent<HTMLElement>) => {
    setAnchorEl(event.currentTarget);
    if (user) {
      await loadFriends();
      await loadAllUsers();
    }
  };

  // 關閉視窗
  const handleClose = () => {
    setAnchorEl(null);
    setEmailInput("");
    setErrorMessage("");
  };

  // 讀好友列表
  const loadFriends = async () => {
    console.log("Kyle:", user?.id);
    if (!user) return;
    try {
      const list = await friendServiceClient.getFriends(user.id);
      setFriends(list);
    } catch (err) {
      console.error("Error fetching friends:", err);
    }
  };

  // 加好友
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
    } catch (err) {
      console.error("Add friend failed:", err);
      setErrorMessage("User not found or already added");
    }
  };

  if (!isAuthenticated) return null;

  return (
    <>
      <IconButton color="inherit" onClick={handleClick} sx={{ ml: 1 }}>
        <Group />
      </IconButton>

      <Menu anchorEl={anchorEl} open={Boolean(anchorEl)} onClose={handleClose} PaperProps={{ sx: { mt: 1.5, width: 360, maxHeight: 520 } }}>
        {/* Header */}
        <Box
          sx={{
            px: 2,
            py: 1.5,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <Typography variant="h6" sx={{ fontWeight: 600 }}>
            Friends
          </Typography>
        </Box>

        <Divider />

        {/* Add Friend */}
        <Box sx={{ px: 2, py: 2 }}>
          <TextField
            fullWidth
            size="small"
            label="Add friend by email"
            value={emailInput}
            onChange={(e) => setEmailInput(e.target.value)}
            onKeyDown={(e) => e.stopPropagation()}
            error={!!errorMessage}
            helperText={errorMessage}
          />
          <Button variant="contained" fullWidth sx={{ mt: 1.5 }} onClick={handleAddFriend}>
            Add Friend
          </Button>
        </Box>

        <Divider />

        {/* Friend List */}
        {friends.length === 0 ? (
          <Box sx={{ px: 2, py: 4, textAlign: "center" }}>
            <Typography variant="body2" color="text.secondary">
              You have no friends yet.
            </Typography>
          </Box>
        ) : (
          friends.map((f) => (
            <MenuItem
              key={f.friendId}
              sx={{
                py: 1.3,
                px: 2,
                borderBottom: "1px solid",
                borderColor: "divider",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <ListItemText primary={f.username} secondary={f.email} primaryTypographyProps={{ fontWeight: 500 }} />

              <IconButton
                edge="end"
                color="error"
                onClick={async (e) => {
                  e.stopPropagation();
                  try {
                    await friendServiceClient.removeFriend(user!.id, f.friendId);
                    await loadFriends();
                  } catch (err) {
                    console.error("Delete friend failed:", err);
                  }
                }}
                sx={{ ml: 1 }}
              >
                <Delete />
              </IconButton>
            </MenuItem>
          ))
        )}

        <Divider sx={{ mt: 1 }} />

        {/* All Users (Test Section) */}
        {/* <Box sx={{ px: 2, py: 1 }}>
          <Typography variant="subtitle2" sx={{ fontWeight: 600, mb: 1 }}>
            All Players (Test Mode)
          </Typography>
        </Box> */}

        {/* {allUsers.length === 0 ? (
          <Box sx={{ px: 2, py: 3, textAlign: "center" }}>
            <Typography variant="body2" color="text.secondary">
              Loading users...
            </Typography>
          </Box>
        ) : (
          allUsers.map((u) => (
            <MenuItem
              key={u.id}
              sx={{
                py: 1.1,
                px: 2,
                borderBottom: "1px solid",
                borderColor: "divider",
              }}
            >
              <ListItemText primary={u.username} secondary={u.email} primaryTypographyProps={{ fontWeight: 500 }} />
            </MenuItem>
          ))
        )} */}
      </Menu>
    </>
  );
};

export default Friends;
