import { DatabaseConnection } from "../infrastructure/database";

export class FriendsService {
  private db: DatabaseConnection;

  constructor() {
    this.db = DatabaseConnection.getInstance();
  }

  async getFriends(userId: string) {
    const rows = this.db.query(
      `
      SELECT
        f.id,
        f.friend_id AS friendId,
        u.username,
        u.email
      FROM friends f
      JOIN users u ON u.id = f.friend_id
      WHERE f.user_id = ?
      `,
      [userId]
    );

    return rows;
  }

  async addFriendByEmail(userId: string, email: string) {
    // 1. 確認 email 對應的 user 是否存在
    const user = this.db.get("SELECT id FROM users WHERE email = ?", [email]);

    if (!user) {
      throw new Error("User not found");
    }

    const friendId = user.id;

    // 不能加自己
    if (userId === friendId) {
      throw new Error("Cannot add yourself as friend");
    }

    const now = Date.now();

    // 雙向插入（去重複：UNIQUE(user_id, friend_id)）
    this.db.run(
      `INSERT OR IGNORE INTO friends (user_id, friend_id, created_at)
       VALUES (?, ?, ?)`,
      [userId, friendId, now]
    );

    this.db.run(
      `INSERT OR IGNORE INTO friends (user_id, friend_id, created_at)
       VALUES (?, ?, ?)`,
      [friendId, userId, now]
    );

    return;
  }

  async deleteFriend(userId: string, friendId: string) {
    // 雙向刪除
    this.db.run(`DELETE FROM friends WHERE user_id = ? AND friend_id = ?`, [userId, friendId]);

    this.db.run(`DELETE FROM friends WHERE user_id = ? AND friend_id = ?`, [friendId, userId]);

    return;
  }
}
