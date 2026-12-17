import type { PlayerState, MonsterEntity, SeasonWorldId, CardinalDirection } from './types';

export interface RemotePlayer {
  id: string;
  name: string;
  color: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: CardinalDirection;
  isMoving: boolean;
  hp: number;
  maxHp: number;
  level: number;
  gender: 'male' | 'female';
  walkPhase: number;
}

export interface MultiplayerState {
  connected: boolean;
  playerId: string | null;
  roomCode: string | null;
  isHost: boolean;
  players: Map<string, RemotePlayer>;
  worldId: SeasonWorldId | null;
  seed: number | null;
  gameState: 'waiting' | 'playing' | 'paused' | 'gameover';
  error: string | null;
}

export type MultiplayerMessageType =
  | 'connected'
  | 'created'
  | 'joined'
  | 'error'
  | 'player_joined'
  | 'player_left'
  | 'host_changed'
  | 'game_started'
  | 'player_update'
  | 'player_attack'
  | 'player_skill'
  | 'monster_sync'
  | 'monster_hit'
  | 'monster_death'
  | 'player_damage'
  | 'player_death'
  | 'game_over'
  | 'chat'
  | 'pong';

export interface MultiplayerMessage {
  type: MultiplayerMessageType;
  playerId?: string;
  roomCode?: string;
  isHost?: boolean;
  maxPlayers?: number;
  players?: RemotePlayer[];
  worldId?: SeasonWorldId;
  seed?: number;
  x?: number;
  y?: number;
  vx?: number;
  vy?: number;
  facing?: CardinalDirection;
  isMoving?: boolean;
  hp?: number;
  maxHp?: number;
  level?: number;
  gender?: 'male' | 'female';
  color?: string;
  name?: string;
  angle?: number;
  skillId?: string;
  monsters?: MonsterEntity[];
  monsterId?: string;
  damage?: number;
  killerId?: string;
  xp?: number;
  source?: string;
  message?: string;
  playerName?: string;
  playerColor?: string;
}

type MessageHandler = (message: MultiplayerMessage) => void;

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private url: string;
  private handlers: Map<MultiplayerMessageType, MessageHandler[]> = new Map();
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 5;
  private reconnectDelay = 1000;
  private pingInterval: number | null = null;
  
  public state: MultiplayerState = {
    connected: false,
    playerId: null,
    roomCode: null,
    isHost: false,
    players: new Map(),
    worldId: null,
    seed: null,
    gameState: 'waiting',
    error: null,
  };

  constructor(url: string = `ws://${window.location.hostname}:3001`) {
    this.url = url;
  }

  connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      try {
        this.ws = new WebSocket(this.url);
        
        this.ws.onopen = () => {
          console.log('Connected to multiplayer server');
          this.state.connected = true;
          this.reconnectAttempts = 0;
          this.startPing();
          this.emit('connected', { type: 'connected' } as MultiplayerMessage);
          resolve();
        };
        
        this.ws.onmessage = (event) => {
          try {
            const message = JSON.parse(event.data) as MultiplayerMessage;
            this.handleMessage(message);
          } catch (err) {
            console.error('Failed to parse message:', err);
          }
        };
        
        this.ws.onclose = () => {
          console.log('Disconnected from multiplayer server');
          this.state.connected = false;
          this.stopPing();
          this.attemptReconnect();
        };
        
        this.ws.onerror = (err) => {
          console.error('WebSocket error:', err);
          if (!this.state.connected) {
            reject(err);
          }
        };
      } catch (err) {
        reject(err);
      }
    });
  }

  private startPing(): void {
    this.pingInterval = window.setInterval(() => {
      if (this.ws?.readyState === WebSocket.OPEN) {
        this.send({ type: 'ping' });
      }
    }, 30000);
  }

  private stopPing(): void {
    if (this.pingInterval) {
      clearInterval(this.pingInterval);
      this.pingInterval = null;
    }
  }

  private attemptReconnect(): void {
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      console.log('Max reconnect attempts reached');
      this.state.error = 'Mất kết nối với máy chủ';
      return;
    }
    
    this.reconnectAttempts++;
    const delay = this.reconnectDelay * Math.pow(2, this.reconnectAttempts - 1);
    console.log(`Reconnecting in ${delay}ms (attempt ${this.reconnectAttempts})`);
    
    setTimeout(() => {
      this.connect().catch(() => {});
    }, delay);
  }

  private handleMessage(message: MultiplayerMessage): void {
    switch (message.type) {
      case 'connected':
        this.state.playerId = message.playerId || null;
        break;
      case 'created':
      case 'joined':
        this.state.roomCode = message.roomCode || null;
        this.state.isHost = message.isHost || false;
        this.state.worldId = message.worldId || null;
        this.state.seed = message.seed || null;
        this.state.gameState = 'waiting';
        this.state.players.clear();
        message.players?.forEach(p => this.state.players.set(p.id, p));
        break;
      case 'player_joined':
        if (message.playerId && message.playerId !== this.state.playerId) {
          const player: RemotePlayer = {
            id: message.playerId,
            name: message.name || 'Unknown',
            color: message.color || '#ffffff',
            x: message.x || 0,
            y: message.y || 0,
            vx: message.vx || 0,
            vy: message.vy || 0,
            facing: message.facing || 'down',
            isMoving: message.isMoving || false,
            hp: message.hp || 100,
            maxHp: message.maxHp || 100,
            level: message.level || 1,
            gender: message.gender || 'male',
            walkPhase: 0,
          };
          this.state.players.set(message.playerId, player);
        }
        break;
      case 'player_left':
        if (message.playerId) {
          this.state.players.delete(message.playerId);
        }
        break;
      case 'host_changed':
        this.state.isHost = message.playerId === this.state.playerId;
        break;
      case 'game_started':
        this.state.gameState = 'playing';
        this.state.players.clear();
        message.players?.forEach(p => this.state.players.set(p.id, p));
        break;
      case 'player_update':
        if (message.playerId && message.playerId !== this.state.playerId) {
          const player = this.state.players.get(message.playerId);
          if (player) {
            if (message.x !== undefined) player.x = message.x;
            if (message.y !== undefined) player.y = message.y;
            if (message.vx !== undefined) player.vx = message.vx;
            if (message.vy !== undefined) player.vy = message.vy;
            if (message.facing !== undefined) player.facing = message.facing;
            if (message.isMoving !== undefined) player.isMoving = message.isMoving;
            if (message.hp !== undefined) player.hp = message.hp;
            if (message.maxHp !== undefined) player.maxHp = message.maxHp;
            if (message.level !== undefined) player.level = message.level;
            if (message.gender !== undefined) player.gender = message.gender;
          }
        }
        break;
      case 'player_attack':
      case 'player_skill':
      case 'monster_sync':
      case 'monster_hit':
      case 'monster_death':
      case 'player_damage':
      case 'player_death':
      case 'game_over':
      case 'chat':
        // These are forwarded to handlers
        break;
    }
    
    this.emit(message.type, message);
  }

  send(message: object): void {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(message));
    }
  }

  createRoom(data: { playerName?: string; worldId?: SeasonWorldId; seed?: number; maxPlayers?: number }): void {
    this.send({
      type: 'create_room',
      data: {
        playerName: data.playerName,
        worldId: data.worldId,
        seed: data.seed,
        maxPlayers: data.maxPlayers,
      },
    });
  }

  joinRoom(roomCode: string, playerName?: string): void {
    this.send({
      type: 'join_room',
      data: {
        roomCode: roomCode.toUpperCase(),
        playerName,
      },
    });
  }

  leaveRoom(): void {
    this.send({ type: 'leave_room' });
    this.state.roomCode = null;
    this.state.isHost = false;
    this.state.players.clear();
    this.state.worldId = null;
    this.state.seed = null;
    this.state.gameState = 'waiting';
  }

  startGame(): void {
    this.send({ type: 'start_game' });
  }

  updatePlayer(data: { x: number; y: number; vx: number; vy: number; facing: CardinalDirection; isMoving: boolean; hp: number; maxHp: number; level: number; gender: 'male' | 'female' }): void {
    this.send({ type: 'player_update', data });
  }

  attack(angle: number, x: number, y: number): void {
    this.send({ type: 'attack', data: { angle, x, y } });
  }

  castSkill(skillId: string, angle: number, x: number, y: number): void {
    this.send({ type: 'skill_cast', data: { skillId, angle, x, y } });
  }

  syncMonsters(monsters: MonsterEntity[]): void {
    this.send({ type: 'monster_sync', data: { monsters } });
  }

  monsterHit(monsterId: string, damage: number): void {
    this.send({ type: 'monster_hit', data: { monsterId, damage } });
  }

  monsterDeath(monsterId: string, xp: number): void {
    this.send({ type: 'monster_death', data: { monsterId, xp } });
  }

  playerDamage(damage: number, source: string): void {
    this.send({ type: 'player_damage', data: { damage, source } });
  }

  playerDeath(): void {
    this.send({ type: 'player_death' });
  }

  sendChat(message: string): void {
    this.send({ type: 'chat', data: { message } });
  }

  on(type: MultiplayerMessageType, handler: MessageHandler): () => void {
    if (!this.handlers.has(type)) {
      this.handlers.set(type, []);
    }
    this.handlers.get(type)!.push(handler);
    
    return () => {
      const handlers = this.handlers.get(type);
      if (handlers) {
        const index = handlers.indexOf(handler);
        if (index !== -1) handlers.splice(index, 1);
      }
    };
  }

  private emit(type: MultiplayerMessageType, message: MultiplayerMessage): void {
    const handlers = this.handlers.get(type);
    if (handlers) {
      handlers.forEach(h => h(message));
    }
  }

  disconnect(): void {
    this.stopPing();
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.state.connected = false;
  }
}

// Singleton instance
let multiplayerInstance: MultiplayerClient | null = null;

export function getMultiplayerClient(): MultiplayerClient {
  if (!multiplayerInstance) {
    const wsUrl = import.meta.env.VITE_WS_URL || `ws://${window.location.hostname}:3001`;
    multiplayerInstance = new MultiplayerClient(wsUrl);
  }
  return multiplayerInstance;
}

export function createMultiplayerClient(url?: string): MultiplayerClient {
  return new MultiplayerClient(url);
}