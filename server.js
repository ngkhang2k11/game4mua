import express from 'express';
import { createServer } from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import dotenv from 'dotenv';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const app = express();
const server = createServer(app);
const wss = new WebSocketServer({ server });

const PORT = process.env.PORT || 3001;

// Room management
interface Player {
  id: string;
  ws: WebSocket;
  name: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: string;
  isMoving: boolean;
  hp: number;
  maxHp: number;
  level: number;
  gender: string;
  color: string;
}

interface Room {
  id: string;
  hostId: string;
  players: Map<string, Player>;
  worldId: string;
  seed: number;
  gameState: 'waiting' | 'playing' | 'paused';
  createdAt: number;
  maxPlayers: number;
}

const rooms = new Map<string, Room>();
const playerToRoom = new Map<string, string>();

// Generate random room code (6 characters)
function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
}

// Generate player color
function getPlayerColor(index: number): string {
  const colors = ['#ff6b6b', '#4ecdc4', '#ffe66d', '#95e1d3', '#f38181', '#aa96da', '#fcbad3', '#a8d8ea'];
  return colors[index % colors.length];
}

// Broadcast to all players in a room except sender
function broadcastToRoom(roomId: string, message: object, excludeId?: string): void {
  const room = rooms.get(roomId);
  if (!room) return;
  
  const data = JSON.stringify(message);
  for (const [id, player] of room.players) {
    if (id !== excludeId && player.ws.readyState === WebSocket.OPEN) {
      player.ws.send(data);
    }
  }
}

// Broadcast to all players in a room
function broadcastToAllInRoom(roomId: string, message: object): void {
  const room = rooms.get(roomId);
  if (!room) return;
  
  const data = JSON.stringify(message);
  for (const [id, player] of room.players) {
    if (player.ws.readyState === WebSocket.OPEN) {
      player.ws.send(data);
    }
  }
}

// Handle player joining a room
function handleJoinRoom(ws: WebSocket, playerId: string, data: any): void {
  const { roomCode, playerName } = data;
  const room = rooms.get(roomCode.toUpperCase());
  
  if (!room) {
    ws.send(JSON.stringify({ type: 'error', message: 'Phòng không tồn tại' }));
    return;
  }
  
  if (room.players.size >= room.maxPlayers) {
    ws.send(JSON.stringify({ type: 'error', message: 'Phòng đã đầy' }));
    return;
  }
  
  if (room.gameState !== 'waiting') {
    ws.send(JSON.stringify({ type: 'error', message: 'Trò chơi đã bắt đầu' }));
    return;
  }
  
  // Add player to room
  const colorIndex = room.players.size;
  const player: Player = {
    id: playerId,
    ws,
    name: playerName || `Người chơi ${colorIndex + 1}`,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    facing: 'down',
    isMoving: false,
    hp: 100,
    maxHp: 100,
    level: 1,
    gender: 'male',
    color: getPlayerColor(colorIndex),
  };
  
  room.players.set(playerId, player);
  playerToRoom.set(playerId, roomCode);
  
  // Notify player they joined successfully
  ws.send(JSON.stringify({
    type: 'joined',
    roomCode: room.id,
    playerId,
    players: Array.from(room.players.values()).map(p => ({
      id: p.id,
      name: p.name,
      color: p.color,
      x: p.x,
      y: p.y,
      facing: p.facing,
      isMoving: p.isMoving,
      hp: p.hp,
      maxHp: p.maxHp,
      level: p.level,
      gender: p.gender,
    })),
    worldId: room.worldId,
    seed: room.seed,
    isHost: playerId === room.hostId,
  }));
  
  // Notify others
  broadcastToRoom(roomCode, {
    type: 'player_joined',
    player: {
      id: player.id,
      name: player.name,
      color: player.color,
      x: player.x,
      y: player.y,
      facing: player.facing,
      isMoving: player.isMoving,
      hp: player.hp,
      maxHp: player.maxHp,
      level: player.level,
      gender: player.gender,
    }
  }, playerId);
}

// Handle player creating a room
function handleCreateRoom(ws: WebSocket, playerId: string, data: any): void {
  const { playerName, worldId, seed, maxPlayers } = data;
  const roomCode = generateRoomCode();
  
  const room: Room = {
    id: roomCode,
    hostId: playerId,
    players: new Map(),
    worldId: worldId || 'spring',
    seed: seed || Date.now(),
    gameState: 'waiting',
    createdAt: Date.now(),
    maxPlayers: maxPlayers || 4,
  };
  
  rooms.set(roomCode, room);
  
  // Add host as first player
  const player: Player = {
    id: playerId,
    ws,
    name: playerName || 'Host',
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    facing: 'down',
    isMoving: false,
    hp: 100,
    maxHp: 100,
    level: 1,
    gender: 'male',
    color: getPlayerColor(0),
  };
  
  room.players.set(playerId, player);
  playerToRoom.set(playerId, roomCode);
  
  ws.send(JSON.stringify({
    type: 'created',
    roomCode,
    playerId,
    players: [{
      id: player.id,
      name: player.name,
      color: player.color,
      x: player.x,
      y: player.y,
      facing: player.facing,
      isMoving: player.isMoving,
      hp: player.hp,
      maxHp: player.maxHp,
      level: player.level,
      gender: player.gender,
    }],
    worldId: room.worldId,
    seed: room.seed,
    isHost: true,
    maxPlayers: room.maxPlayers,
  }));
}

// Handle player leaving
function handleLeaveRoom(playerId: string): void {
  const roomCode = playerToRoom.get(playerId);
  if (!roomCode) return;
  
  const room = rooms.get(roomCode);
  if (!room) return;
  
  const player = room.players.get(playerId);
  room.players.delete(playerId);
  playerToRoom.delete(playerId);
  
  if (player) {
    broadcastToRoom(roomCode, {
      type: 'player_left',
      playerId,
    });
  }
  
  // If host left, assign new host or close room
  if (playerId === room.hostId) {
    if (room.players.size > 0) {
      const newHostId = room.players.keys().next().value;
      room.hostId = newHostId;
      const newHost = room.players.get(newHostId);
      if (newHost) {
        newHost.ws.send(JSON.stringify({ type: 'host_changed', playerId: newHostId }));
      }
      broadcastToRoom(roomCode, { type: 'host_changed', playerId: newHostId });
    } else {
      rooms.delete(roomCode);
    }
  }
  
  // If room empty, delete it
  if (room.players.size === 0) {
    rooms.delete(roomCode);
  }
}

// Handle game start
function handleStartGame(playerId: string): void {
  const roomCode = playerToRoom.get(playerId);
  if (!roomCode) return;
  
  const room = rooms.get(roomCode);
  if (!room) return;
  
  if (playerId !== room.hostId) {
    const player = room.players.get(playerId);
    player?.ws.send(JSON.stringify({ type: 'error', message: 'Chỉ host mới có thể bắt đầu trò chơi' }));
    return;
  }
  
  room.gameState = 'playing';
  
  // Assign spawn positions to all players
  const spawnPositions = [
    { x: 400, y: 300 },
    { x: 450, y: 300 },
    { x: 400, y: 350 },
    { x: 450, y: 350 },
  ];
  
  let i = 0;
  for (const [id, player] of room.players) {
    const pos = spawnPositions[i] || { x: 400 + i * 50, y: 300 };
    player.x = pos.x;
    player.y = pos.y;
    i++;
  }
  
  broadcastToAllInRoom(roomCode, {
    type: 'game_started',
    players: Array.from(room.players.values()).map(p => ({
      id: p.id,
      name: p.name,
      color: p.color,
      x: p.x,
      y: p.y,
      facing: p.facing,
      isMoving: p.isMoving,
      hp: p.hp,
      maxHp: p.maxHp,
      level: p.level,
      gender: p.gender,
    })),
    worldId: room.worldId,
    seed: room.seed,
  });
}

// Handle player state update
function handlePlayerUpdate(playerId: string, data: any): void {
  const roomCode = playerToRoom.get(playerId);
  if (!roomCode) return;
  
  const room = rooms.get(roomCode);
  if (!room || room.gameState !== 'playing') return;
  
  const player = room.players.get(playerId);
  if (!player) return;
  
  // Update player state
  if (data.x !== undefined) player.x = data.x;
  if (data.y !== undefined) player.y = data.y;
  if (data.vx !== undefined) player.vx = data.vx;
  if (data.vy !== undefined) player.vy = data.vy;
  if (data.facing !== undefined) player.facing = data.facing;
  if (data.isMoving !== undefined) player.isMoving = data.isMoving;
  if (data.hp !== undefined) player.hp = data.hp;
  if (data.maxHp !== undefined) player.maxHp = data.maxHp;
  if (data.level !== undefined) player.level = data.level;
  if (data.gender !== undefined) player.gender = data.gender;
  
  // Broadcast to other players
  broadcastToRoom(roomCode, {
    type: 'player_update',
    playerId,
    x: player.x,
    y: player.y,
    vx: player.vx,
    vy: player.vy,
    facing: player.facing,
    isMoving: player.isMoving,
    hp: player.hp,
    maxHp: player.maxHp,
    level: player.level,
    gender: player.gender,
  }, playerId);
}

// Handle attack
function handleAttack(playerId: string, data: any): void {
  const roomCode = playerToRoom.get(playerId);
  if (!roomCode) return;
  
  const room = rooms.get(roomCode);
  if (!room || room.gameState !== 'playing') return;
  
  broadcastToRoom(roomCode, {
    type: 'player_attack',
    playerId,
    angle: data.angle,
    x: data.x,
    y: data.y,
  }, playerId);
}

// Handle skill cast
function handleSkillCast(playerId: string, data: any): void {
  const roomCode = playerToRoom.get(playerId);
  if (!roomCode) return;
  
  const room = rooms.get(roomCode);
  if (!room || room.gameState !== 'playing') return;
  
  broadcastToRoom(roomCode, {
    type: 'player_skill',
    playerId,
    skillId: data.skillId,
    angle: data.angle,
    x: data.x,
    y: data.y,
  }, playerId);
}

// Handle monster sync (host only)
function handleMonsterSync(playerId: string, data: any): void {
  const roomCode = playerToRoom.get(playerId);
  if (!roomCode) return;
  
  const room = rooms.get(roomCode);
  if (!room || room.gameState !== 'playing') return;
  
  if (playerId !== room.hostId) return; // Only host can sync monsters
  
  broadcastToRoom(roomCode, {
    type: 'monster_sync',
    monsters: data.monsters,
  }, playerId);
}

// Handle monster hit
function handleMonsterHit(playerId: string, data: any): void {
  const roomCode = playerToRoom.get(playerId);
  if (!roomCode) return;
  
  const room = rooms.get(roomCode);
  if (!room || room.gameState !== 'playing') return;
  
  broadcastToRoom(roomCode, {
    type: 'monster_hit',
    monsterId: data.monsterId,
    damage: data.damage,
    killerId: playerId,
  }, playerId);
}

// Handle monster death
function handleMonsterDeath(playerId: string, data: any): void {
  const roomCode = playerToRoom.get(playerId);
  if (!roomCode) return;
  
  const room = rooms.get(roomCode);
  if (!room || room.gameState !== 'playing') return;
  
  broadcastToAllInRoom(roomCode, {
    type: 'monster_death',
    monsterId: data.monsterId,
    killerId: playerId,
    xp: data.xp,
  });
}

// Handle player damage
function handlePlayerDamage(playerId: string, data: any): void {
  const roomCode = playerToRoom.get(playerId);
  if (!roomCode) return;
  
  const room = rooms.get(roomCode);
  if (!room || room.gameState !== 'playing') return;
  
  const player = room.players.get(playerId);
  if (player) {
    player.hp = Math.max(0, player.hp - data.damage);
  }
  
  broadcastToAllInRoom(roomCode, {
    type: 'player_damage',
    playerId,
    damage: data.damage,
    hp: player?.hp || 0,
    source: data.source,
  });
}

// Handle player death
function handlePlayerDeath(playerId: string): void {
  const roomCode = playerToRoom.get(playerId);
  if (!roomCode) return;
  
  const room = rooms.get(roomCode);
  if (!room) return;
  
  broadcastToAllInRoom(roomCode, {
    type: 'player_death',
    playerId,
  });
  
  // Check if all players dead
  const alivePlayers = Array.from(room.players.values()).filter(p => p.hp > 0);
  if (alivePlayers.length === 0) {
    room.gameState = 'waiting';
    broadcastToAllInRoom(roomCode, {
      type: 'game_over',
      message: 'Tất cả người chơi đã bị tiêu diệt!',
    });
  }
}

// Handle chat message
function handleChat(playerId: string, data: any): void {
  const roomCode = playerToRoom.get(playerId);
  if (!roomCode) return;
  
  const room = rooms.get(roomCode);
  if (!room) return;
  
  const player = room.players.get(playerId);
  if (!player) return;
  
  broadcastToAllInRoom(roomCode, {
    type: 'chat',
    playerId,
    playerName: player.name,
    playerColor: player.color,
    message: data.message,
  });
}

// WebSocket connection handler
wss.on('connection', (ws: WebSocket) => {
  const playerId = `player_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  console.log(`Player connected: ${playerId}`);
  
  ws.on('message', (data: Buffer) => {
    try {
      const message = JSON.parse(data.toString());
      
      switch (message.type) {
        case 'create_room':
          handleCreateRoom(ws, playerId, message.data);
          break;
        case 'join_room':
          handleJoinRoom(ws, playerId, message.data);
          break;
        case 'leave_room':
          handleLeaveRoom(playerId);
          break;
        case 'start_game':
          handleStartGame(playerId);
          break;
        case 'player_update':
          handlePlayerUpdate(playerId, message.data);
          break;
        case 'attack':
          handleAttack(playerId, message.data);
          break;
        case 'skill_cast':
          handleSkillCast(playerId, message.data);
          break;
        case 'monster_sync':
          handleMonsterSync(playerId, message.data);
          break;
        case 'monster_hit':
          handleMonsterHit(playerId, message.data);
          break;
        case 'monster_death':
          handleMonsterDeath(playerId, message.data);
          break;
        case 'player_damage':
          handlePlayerDamage(playerId, message.data);
          break;
        case 'player_death':
          handlePlayerDeath(playerId);
          break;
        case 'chat':
          handleChat(playerId, message.data);
          break;
        case 'ping':
          ws.send(JSON.stringify({ type: 'pong' }));
          break;
      }
    } catch (err) {
      console.error('Error processing message:', err);
    }
  });
  
  ws.on('close', () => {
    console.log(`Player disconnected: ${playerId}`);
    handleLeaveRoom(playerId);
  });
  
  ws.on('error', (err) => {
    console.error(`WebSocket error for ${playerId}:`, err);
  });
  
  // Send player ID
  ws.send(JSON.stringify({ type: 'connected', playerId }));
});

// Serve static files in production
app.use(express.static(join(__dirname, 'dist')));

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', rooms: rooms.size });
});

// Get room info
app.get('/api/room/:code', (req, res) => {
  const room = rooms.get(req.params.code.toUpperCase());
  if (!room) {
    return res.status(404).json({ error: 'Room not found' });
  }
  res.json({
    code: room.id,
    playerCount: room.players.size,
    maxPlayers: room.maxPlayers,
    gameState: room.gameState,
    worldId: room.worldId,
  });
});

server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
  console.log(`WebSocket server ready`);
});

// Cleanup empty rooms periodically
setInterval(() => {
  const now = Date.now();
  for (const [code, room] of rooms) {
    if (room.players.size === 0 && now - room.createdAt > 60000) {
      rooms.delete(code);
    }
  }
}, 30000);