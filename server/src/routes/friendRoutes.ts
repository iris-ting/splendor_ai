import { Router } from "express";
import { FriendsController } from "../controllers/friendController";

export default function friendsRoutes(): Router {
  const router = Router();
  const controller = new FriendsController();

  router.get("/:userId", controller.getFriends); // 取得好友清單
  router.post("/:userId", controller.addFriendByEmail); // 加好友
  router.delete("/:userId/:friendId", controller.deleteFriend);

  return router;
}
