import { Request, Response } from "express";
import { FriendsService } from "../services/friendService";

export class FriendsController {
  private service: FriendsService;

  constructor() {
    this.service = new FriendsService();
  }

  // GET /api/friends/:userId
  getFriends = async (req: Request, res: Response): Promise<void> => {
    try {
      const { userId } = req.params;
      const list = await this.service.getFriends(userId);
      res.status(200).json(list);
    } catch (err) {
      console.error("Error getting friends:", err);
      res.status(500).json({ error: "Failed to get friends" });
    }
  };

  // POST /api/friends/:userId  { email }
  addFriendByEmail = async (req: Request, res: Response): Promise<void> => {
    try {
      const { userId } = req.params;
      const { email } = req.body;

      if (!email) {
        res.status(400).json({ error: "Email is required" });
        return;
      }

      await this.service.addFriendByEmail(userId, email);
      res.status(200).json({ success: true });
    } catch (err) {
      console.error("Error adding friend:", err);
      res.status(400).json({ error: (err as Error).message });
    }
  };

  // DELETE /api/friends/:userId/:friendId
  deleteFriend = async (req: Request, res: Response): Promise<void> => {
    try {
      const { userId, friendId } = req.params;

      if (!userId || !friendId) {
        res.status(400).json({ error: "userId and friendId are required" });
        return;
      }

      await this.service.deleteFriend(userId, friendId);
      res.status(200).json({ success: true });
    } catch (err) {
      console.error("Error deleting friend:", err);
      res.status(500).json({ error: "Failed to delete friend" });
    }
  };
}
