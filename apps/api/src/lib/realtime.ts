import type { Server as SocketIOServer } from "socket.io";

export interface RealtimeHub {
  emitJobChanged(jobId: string, userIds: string[]): void;
  emitElectricianOffersChanged(electricianId: string): void;
}

export const noopRealtimeHub: RealtimeHub = {
  emitJobChanged() {},
  emitElectricianOffersChanged() {},
};

export function createSocketRealtimeHub(io: SocketIOServer): RealtimeHub {
  return {
    emitJobChanged(jobId: string, userIds: string[]) {
      // A4.3: Live messages only say "this job changed". The client then fetches fresh data.
      io.to(`job:${jobId}`).emit("job:changed", { jobId });
      for (const uid of new Set(userIds)) {
        io.to(`user:${uid}`).emit("job:changed", { jobId });
      }
    },
    emitElectricianOffersChanged(electricianId: string) {
      io.to(`user:${electricianId}`).emit("offers:changed", {});
    },
  };
}
