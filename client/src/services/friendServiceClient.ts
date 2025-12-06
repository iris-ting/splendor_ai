import axios from "axios";

// 和 userServiceClient 一樣使用 BASE URL
const API_BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:3001/api";

export interface FriendInfo {
  id: number; // row id from friends table
  friendId: string; // friend's userId
  username: string;
  email: string;
}

class FriendServiceClient {
  private baseURL: string;

  constructor() {
    this.baseURL = `${API_BASE_URL}/friends`;
  }

  async getFriends(userId: string): Promise<FriendInfo[]> {
    const response = await axios.get(`${this.baseURL}/${userId}`);
    return response.data as FriendInfo[];
  }

  async addFriendByEmail(userId: string, email: string): Promise<void> {
    console.log("Adding friend with email:", email);
    await axios.post(`${this.baseURL}/${userId}`, { email });
  }

  async removeFriend(userId: string, friendId: string): Promise<void> {
    console.log(`Removing friend: user=${userId} friend=${friendId}`);
    await axios.delete(`${this.baseURL}/${userId}/${friendId}`);
  }
}

export const friendServiceClient = new FriendServiceClient();
