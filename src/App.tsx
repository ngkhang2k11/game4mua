/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, useRef, useCallback } from 'react';
import { GameViewport } from './components/GameViewport';
import { RoomModal, WaitingRoom } from './components/RoomModal';
import { getMultiplayerClient } from './game/multiplayer';
import type { SeasonWorldId } from './game/types';

export default function App() {
  const [showRoomModal, setShowRoomModal] = useState(false);
  const [waitingRoom, setWaitingRoom] = useState<{
    roomCode: string;
    players: Array<{
      id: string;
      name: string;
      color: string;
      x: number;
      y: number;
      facing: string;
      isMoving: boolean;
      hp: number;
      maxHp: number;
      level: number;
      gender: string;
    }>;
    isHost: boolean;
    maxPlayers: number;
    worldId: SeasonWorldId;
  } | null>(null);
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const clientRef = useRef(getMultiplayerClient());
  const cleanupRefs = useRef<(() => void)[]>([]);

  useEffect(() => {
    const client = clientRef.current;

    // Handle connection
    const unsubscribeConnected = client.on('connected', () => {
      console.log('Multiplayer connected');
    });

    // Handle room created
    const unsubscribeCreated = client.on('created', (msg) => {
      setIsConnecting(false);
      setConnectionError(null);
      setShowRoomModal(false);
      setWaitingRoom({
        roomCode: msg.roomCode!,
        players: msg.players || [],
        isHost: msg.isHost || false,
        maxPlayers: msg.maxPlayers || 4,
        worldId: msg.worldId || 'spring',
      });
    });

    // Handle room joined
    const unsubscribeJoined = client.on('joined', (msg) => {
      setIsConnecting(false);
      setConnectionError(null);
      setShowRoomModal(false);
      setWaitingRoom({
        roomCode: msg.roomCode!,
        players: msg.players || [],
        isHost: msg.isHost || false,
        maxPlayers: msg.maxPlayers || 4,
        worldId: msg.worldId || 'spring',
      });
    });

    // Handle player joined
    const unsubscribePlayerJoined = client.on('player_joined', (msg) => {
      setWaitingRoom((prev) => {
        if (!prev) return prev;
        const newPlayer = {
          id: msg.playerId!,
          name: msg.name || 'Unknown',
          color: msg.color || '#ffffff',
          x: msg.x || 0,
          y: msg.y || 0,
          facing: msg.facing || 'down',
          isMoving: msg.isMoving || false,
          hp: msg.hp || 100,
          maxHp: msg.maxHp || 100,
          level: msg.level || 1,
          gender: msg.gender || 'male',
        };
        if (prev.players.some(p => p.id === newPlayer.id)) return prev;
        return { ...prev, players: [...prev.players, newPlayer] };
      });
    });

    // Handle player left
    const unsubscribePlayerLeft = client.on('player_left', (msg) => {
      setWaitingRoom((prev) => {
        if (!prev) return prev;
        return { ...prev, players: prev.players.filter(p => p.id !== msg.playerId) };
      });
    });

    // Handle host changed
    const unsubscribeHostChanged = client.on('host_changed', (msg) => {
      setWaitingRoom((prev) => {
        if (!prev) return prev;
        return { ...prev, isHost: msg.playerId === client.state.playerId };
      });
    });

    // Handle game started
    const unsubscribeGameStarted = client.on('game_started', (msg) => {
      setWaitingRoom((prev) => {
        if (!prev) return prev;
        return { ...prev, players: msg.players || [] };
      });
      // Navigate to game with multiplayer params
      const params = new URLSearchParams();
      params.set('multiplayer', '1');
      params.set('roomCode', client.state.roomCode || '');
      params.set('playerId', client.state.playerId || '');
      params.set('world', msg.worldId || 'spring');
      params.set('seed', String(msg.seed || Date.now()));
      window.location.search = params.toString();
    });

    // Handle errors
    const unsubscribeError = client.on('error', (msg) => {
      setIsConnecting(false);
      setConnectionError(msg.message || 'Đã xảy ra lỗi');
    });

    cleanupRefs.current = [
      unsubscribeConnected,
      unsubscribeCreated,
      unsubscribeJoined,
      unsubscribePlayerJoined,
      unsubscribePlayerLeft,
      unsubscribeHostChanged,
      unsubscribeGameStarted,
      unsubscribeError,
    ];

    // Connect to server
    client.connect().catch((err) => {
      console.error('Failed to connect to multiplayer server:', err);
      setConnectionError('Không thể kết nối đến máy chủ');
    });

    return () => {
      cleanupRefs.current.forEach(fn => fn());
      client.disconnect();
    };
  }, []);

  const handleCreateRoom = useCallback((data: { playerName: string; worldId: SeasonWorldId; maxPlayers: number }) => {
    setIsConnecting(true);
    setConnectionError(null);
    clientRef.current.createRoom({
      playerName: data.playerName,
      worldId: data.worldId,
      maxPlayers: data.maxPlayers,
    });
  }, []);

  const handleJoinRoom = useCallback((data: { roomCode: string; playerName: string }) => {
    setIsConnecting(true);
    setConnectionError(null);
    clientRef.current.joinRoom(data.roomCode, data.playerName);
  }, []);

  const handleStartGame = useCallback(() => {
    clientRef.current.startGame();
  }, []);

  const handleLeaveRoom = useCallback(() => {
    clientRef.current.leaveRoom();
    setWaitingRoom(null);
  }, []);

  const handleCopyCode = useCallback(() => {
    if (waitingRoom) {
      navigator.clipboard.writeText(waitingRoom.roomCode);
    }
  }, [waitingRoom]);

  return (
    <>
      <GameViewport />
      <RoomModal
        isOpen={showRoomModal}
        onClose={() => setShowRoomModal(false)}
        onCreateRoom={handleCreateRoom}
        onJoinRoom={handleJoinRoom}
        isConnecting={isConnecting}
        connectionError={connectionError}
      />
      {waitingRoom && (
        <WaitingRoom
          roomCode={waitingRoom.roomCode}
          players={waitingRoom.players}
          isHost={waitingRoom.isHost}
          maxPlayers={waitingRoom.maxPlayers}
          worldId={waitingRoom.worldId}
          onStartGame={handleStartGame}
          onLeaveRoom={handleLeaveRoom}
          onCopyCode={handleCopyCode}
          copied={false}
        />
      )}
    </>
  );
}