import { io, type Socket } from "socket.io-client";

export function createRealtimeSocket(): Socket {
  return io(window.location.origin, {
    path: "/socket.io",
    withCredentials: true,
    transports: ["websocket", "polling"],
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 5000,
  });
}
