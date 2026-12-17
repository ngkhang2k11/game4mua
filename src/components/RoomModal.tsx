import { useState, useEffect, useRef } from 'react';
import { X, Users, Copy, Check, Loader2, AlertCircle } from 'lucide-react';
import type { SeasonWorldId } from '../game/types';
import { WORLD_META, WORLD_ORDER } from '../game/constants';

interface RoomModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreateRoom: (data: { playerName: string; worldId: SeasonWorldId; maxPlayers: number }) => void;
  onJoinRoom: (data: { roomCode: string; playerName: string }) => void;
  isConnecting?: boolean;
  connectionError?: string | null;
}

export function RoomModal({ isOpen, onClose, onCreateRoom, onJoinRoom, isConnecting, connectionError }: RoomModalProps) {
  const [activeTab, setActiveTab] = useState<'create' | 'join'>('create');
  const [playerName, setPlayerName] = useState('');
  const [joinPlayerName, setJoinPlayerName] = useState('');
  const [roomCode, setRoomCode] = useState('');
  const [selectedWorld, setSelectedWorld] = useState<SeasonWorldId>('spring');
  const [maxPlayers, setMaxPlayers] = useState(4);
  const [createdRoomCode, setCreatedRoomCode] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      const savedName = localStorage.getItem('playerName') || '';
      if (savedName) {
        setPlayerName(savedName);
        setJoinPlayerName(savedName);
      }
      setActiveTab('create');
      setCreatedRoomCode(null);
      setCopied(false);
    }
  }, [isOpen]);

  useEffect(() => {
    if (activeTab === 'join') {
      inputRef.current?.focus();
    }
  }, [activeTab]);

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!playerName.trim()) return;
    localStorage.setItem('playerName', playerName.trim());
    onCreateRoom({ playerName: playerName.trim(), worldId: selectedWorld, maxPlayers });
  };

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomCode.trim() || !joinPlayerName.trim()) return;
    localStorage.setItem('playerName', joinPlayerName.trim());
    onJoinRoom({ roomCode: roomCode.trim().toUpperCase(), playerName: joinPlayerName.trim() });
  };

  const copyRoomCode = async () => {
    if (createdRoomCode) {
      await navigator.clipboard.writeText(createdRoomCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="bg-[#1e2430] border border-[#3a4558] rounded-xl w-full max-w-md overflow-hidden shadow-2xl animate-slide-up">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-[#3a4558]">
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <Users className="w-5 h-5 text-[#4ecdc4]" />
            Chơi nhiều người
          </h2>
          <button
            onClick={onClose}
            className="p-2 rounded-lg hover:bg-[#2a3444] transition-colors text-gray-400 hover:text-white"
            aria-label="Đóng"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Connection Error */}
        {connectionError && (
          <div className="mx-4 mt-3 p-3 bg-red-500/20 border border-red-500/50 rounded-lg flex items-center gap-2 text-red-300">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span className="text-sm">{connectionError}</span>
          </div>
        )}

        {/* Tabs */}
        <div className="flex border-b border-[#3a4558]">
          <button
            onClick={() => setActiveTab('create')}
            className={`flex-1 py-3 px-4 text-sm font-medium transition-colors ${
              activeTab === 'create'
                ? 'text-[#4ecdc4] border-b-2 border-[#4ecdc4]'
                : 'text-gray-400 hover:text-white'
            }`}
          >
            Tạo phòng
          </button>
          <button
            onClick={() => setActiveTab('join')}
            className={`flex-1 py-3 px-4 text-sm font-medium transition-colors ${
              activeTab === 'join'
                ? 'text-[#4ecdc4] border-b-2 border-[#4ecdc4]'
                : 'text-gray-400 hover:text-white'
            }`}
          >
            Tham gia phòng
          </button>
        </div>

        {/* Content */}
        <div className="p-4">
          {activeTab === 'create' && (
            <form onSubmit={handleCreateSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">Tên của bạn</label>
                <input
                  type="text"
                  value={playerName}
                  onChange={(e) => setPlayerName(e.target.value)}
                  placeholder="Nhập tên..."
                  maxLength={16}
                  className="w-full px-3 py-2 bg-[#14181f] border border-[#3a4558] rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-[#4ecdc4] focus:ring-1 focus:ring-[#4ecdc4]"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">Thế giới</label>
                <select
                  value={selectedWorld}
                  onChange={(e) => setSelectedWorld(e.target.value as SeasonWorldId)}
                  className="w-full px-3 py-2 bg-[#14181f] border border-[#3a4558] rounded-lg text-white focus:outline-none focus:border-[#4ecdc4] focus:ring-1 focus:ring-[#4ecdc4]"
                >
                  {WORLD_ORDER.map((world) => (
                    <option key={world} value={world}>
                      {WORLD_META[world as SeasonWorldId].name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">Số người tối đa: {maxPlayers}</label>
                <input
                  type="range"
                  min="2"
                  max="4"
                  value={maxPlayers}
                  onChange={(e) => setMaxPlayers(Number(e.target.value))}
                  className="w-full h-2 bg-[#3a4558] rounded-lg appearance-none accent-[#4ecdc4]"
                />
              </div>

              <button
                type="submit"
                disabled={isConnecting || !playerName.trim()}
                className="w-full py-3 px-4 bg-[#4ecdc4] hover:bg-[#3dbdb5] disabled:bg-[#4ecdc4]/50 disabled:cursor-not-allowed text-[#14181f] font-bold rounded-lg transition-colors flex items-center justify-center gap-2"
              >
                {isConnecting ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    Đang tạo phòng...
                  </>
                ) : (
                  'Tạo phòng'
                )}
              </button>
            </form>
          )}

          {activeTab === 'join' && (
            <form onSubmit={handleJoinSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">Tên của bạn</label>
                <input
                  type="text"
                  value={joinPlayerName}
                  onChange={(e) => setJoinPlayerName(e.target.value)}
                  placeholder="Nhập tên..."
                  maxLength={16}
                  className="w-full px-3 py-2 bg-[#14181f] border border-[#3a4558] rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-[#4ecdc4] focus:ring-1 focus:ring-[#4ecdc4]"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1">Mã phòng</label>
                <div className="relative">
                  <input
                    ref={inputRef}
                    type="text"
                    value={roomCode}
                    onChange={(e) => setRoomCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                    placeholder="VD: ABC123"
                    maxLength={6}
                    className="w-full px-3 py-2 bg-[#14181f] border border-[#3a4558] rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-[#4ecdc4] focus:ring-1 focus:ring-[#4ecdc4] text-center tracking-widest font-mono text-lg"
                    required
                  />
                </div>
                <p className="text-xs text-gray-500 mt-1">Mã phòng gồm 6 ký tự (chữ cái và số)</p>
              </div>

              <button
                type="submit"
                disabled={isConnecting || !roomCode.trim() || !joinPlayerName.trim()}
                className="w-full py-3 px-4 bg-[#4ecdc4] hover:bg-[#3dbdb5] disabled:bg-[#4ecdc4]/50 disabled:cursor-not-allowed text-[#14181f] font-bold rounded-lg transition-colors flex items-center justify-center gap-2"
              >
                {isConnecting ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    Đang tham gia...
                  </>
                ) : (
                  'Tham gia phòng'
                )}
              </button>
            </form>
          )}

          {/* Created Room Code Display */}
          {createdRoomCode && (
            <div className="mt-6 p-4 bg-[#14181f] border border-[#4ecdc4]/50 rounded-lg animate-fade-in">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-medium text-gray-300">Mã phòng của bạn</span>
                <span className="text-xs text-[#4ecdc4]">Chia sẻ mã này cho bạn bè</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="flex-1 text-2xl font-mono font-bold text-[#4ecdc4] tracking-widest text-center py-2 bg-[#0d1117] rounded-lg border border-[#3a4558]">
                  {createdRoomCode}
                </span>
                <button
                  onClick={copyRoomCode}
                  className="p-2 bg-[#4ecdc4]/20 hover:bg-[#4ecdc4]/30 text-[#4ecdc4] rounded-lg transition-colors flex items-center justify-center"
                  aria-label={copied ? 'Đã sao chép' : 'Sao chép mã phòng'}
                >
                  {copied ? <Check className="w-5 h-5" /> : <Copy className="w-5 h-5" />}
                </button>
              </div>
              <p className="text-xs text-gray-500 mt-2 text-center">Nhấn nút sao chép để chia sẻ nhanh</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

interface WaitingRoomProps {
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
  onStartGame: () => void;
  onLeaveRoom: () => void;
  onCopyCode: () => void;
  copied: boolean;
}

export function WaitingRoom({ roomCode, players, isHost, maxPlayers, worldId, onStartGame, onLeaveRoom, onCopyCode, copied }: WaitingRoomProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="bg-[#1e2430] border border-[#3a4558] rounded-xl w-full max-w-lg overflow-hidden shadow-2xl animate-slide-up">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-[#3a4558]">
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-full bg-green-500 animate-pulse" />
            <h2 className="text-xl font-bold text-white">Đang chờ người chơi</h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={onCopyCode}
              className="p-2 rounded-lg hover:bg-[#2a3444] transition-colors text-gray-400 hover:text-white flex items-center gap-1"
              aria-label={copied ? 'Đã sao chép' : 'Sao chép mã phòng'}
            >
              <span className="font-mono text-sm text-gray-300 hidden sm:block">{roomCode}</span>
              {copied ? <Check className="w-4 h-4 text-green-400" /> : <Copy className="w-4 h-4" />}
            </button>
            <button
              onClick={onLeaveRoom}
              className="p-2 rounded-lg hover:bg-[#2a3444] transition-colors text-gray-400 hover:text-red-400"
              aria-label="Rời phòng"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
              </svg>
            </button>
          </div>
        </div>

        {/* Room Info */}
        <div className="px-4 py-3 border-b border-[#3a4558] bg-[#14181f]/50">
          <div className="flex items-center justify-between text-sm">
            <span className="text-gray-400">Thế giới: <span className="text-white capitalize">{WORLD_META[worldId].name}</span></span>
            <span className="text-gray-400">{players.length}/{maxPlayers} người chơi</span>
          </div>
        </div>

        {/* Players List */}
        <div className="p-4 max-h-64 overflow-y-auto">
          <ul className="space-y-2">
            {players.map((player, index) => (
              <li key={player.id} className="flex items-center gap-3 p-3 bg-[#14181f] rounded-lg border border-[#3a4558]">
                <div className="w-8 h-8 rounded-full flex items-center justify-center font-bold text-white flex-shrink-0" style={{ backgroundColor: player.color }}>
                  {index === 0 ? '★' : String(index + 1)}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-white truncate">{player.name}</span>
                    {index === 0 && <span className="text-xs px-2 py-0.5 bg-yellow-500/20 text-yellow-400 rounded-full">Host</span>}
                    {player.id !== players[0]?.id && <span className="text-xs px-2 py-0.5 bg-blue-500/20 text-blue-400 rounded-full">Khách</span>}
                  </div>
                  <div className="text-xs text-gray-500">Cấp {player.level} • HP {player.hp}/{player.maxHp}</div>
                </div>
              </li>
            ))}
            {players.length < maxPlayers && (
              <li className="flex items-center gap-3 p-3 bg-[#14181f] rounded-lg border-2 border-dashed border-[#3a4558] text-gray-500">
                <div className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 bg-[#3a4558]">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z" />
                  </svg>
                </div>
                <span>Đang chờ người chơi tham gia...</span>
              </li>
            )}
          </ul>
        </div>

        {/* Start Button (Host only) */}
        {isHost && (
          <div className="px-4 pb-4 pt-2 border-t border-[#3a4558]">
            <button
              onClick={onStartGame}
              disabled={players.length < 2}
              className="w-full py-3 px-4 bg-[#4ecdc4] hover:bg-[#3dbdb5] disabled:bg-[#4ecdc4]/50 disabled:cursor-not-allowed text-[#14181f] font-bold rounded-lg transition-colors flex items-center justify-center gap-2"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" />
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              Bắt đầu trò chơi
            </button>
            {players.length < 2 && (
              <p className="text-xs text-gray-500 text-center mt-2">Cần ít nhất 2 người chơi để bắt đầu</p>
            )}
          </div>
        )}

        {!isHost && (
          <div className="px-4 pb-4 pt-2 border-t border-[#3a4558] text-center text-gray-500 text-sm">
            Đang chờ host bắt đầu trò chơi...
          </div>
        )}
      </div>
    </div>
  );
}