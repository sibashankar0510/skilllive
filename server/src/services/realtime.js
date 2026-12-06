// Holds the Socket.IO instance so services/controllers can push events without circular imports.
let io = null;
export const setIO = (instance) => { io = instance; };
export const getIO = () => io;
export const emitToUser = (userId, event, payload) => io?.to(`user:${userId}`).emit(event, payload);
export const emitToRoom = (roomId, event, payload) => io?.to(`room:${roomId}`).emit(event, payload);
