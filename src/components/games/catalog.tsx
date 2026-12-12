import {
  Activity,
  Bike,
  Bird,
  Brain,
  Cake as CakeIcon,
  Car,
  CircleDot,
  Columns3,
  Crosshair,
  Crown,
  Dices,
  Disc3,
  Eye,
  Ghost,
  Hash,
  HelpCircle,
  Layers,
  Pickaxe,
  Rocket,
  Scissors,
  Search,
  Shield,
  Skull,
  Sparkles,
  Swords,
  Target,
  Trophy,
  Volleyball,
  Zap,
  Grid3x3,
} from "lucide-react";
import type { ReactNode } from "react";

export interface GameEntry {
  id: string;
  title: string;
  desc: string;
  icon: ReactNode;
  grad: string;
}
export type Engine = "shooter" | "world" | "table" | "board" | "room" | "sports";
export interface Game3DEntry extends GameEntry {
  engine: Engine;
  mode: string;
  /** squad games: every AI is on your side and follows you (enemies are bots) */
  squad?: boolean;
}

export const GAMES_2D: GameEntry[] = [
  { id: "racing", title: "Racing", desc: "Race every AI to 1000m over hills", icon: <Car className="h-6 w-6" />, grad: "from-fuchsia-500 to-violet-600" },
  { id: "fight", title: "Fight Squad", desc: "You lead 11 AIs vs 12 bots", icon: <Swords className="h-6 w-6" />, grad: "from-pink-500 to-rose-600" },
  { id: "shooter", title: "Shooting Squad", desc: "Your AI squad vs bot waves", icon: <Crosshair className="h-6 w-6" />, grad: "from-violet-500 to-indigo-600" },
  { id: "carrom", title: "Carrom", desc: "4 players · you + 3 AIs", icon: <Target className="h-6 w-6" />, grad: "from-amber-300 to-rose-500" },
  { id: "ludo", title: "Ludo", desc: "You vs 3 AI colours", icon: <Grid3x3 className="h-6 w-6" />, grad: "from-red-400 to-blue-500" },
  { id: "snakes", title: "Snakes & Ladders", desc: "AIs roll their own dice", icon: <Dices className="h-6 w-6" />, grad: "from-lime-400 to-emerald-600" },
  { id: "snakearena", title: "Snake Arena", desc: "Eat apples, outlast AI snakes", icon: <Activity className="h-6 w-6" />, grad: "from-emerald-400 to-teal-600" },
  { id: "flappy", title: "Flappy Race", desc: "Flap through pipes vs AI birds", icon: <Bird className="h-6 w-6" />, grad: "from-sky-400 to-indigo-500" },
  { id: "connect4", title: "Connect Four", desc: "Drop discs vs a minimax AI", icon: <Columns3 className="h-6 w-6" />, grad: "from-rose-400 to-amber-500" },
  { id: "rps", title: "RPS League", desc: "Rock-paper-scissors vs 4 AIs", icon: <Scissors className="h-6 w-6" />, grad: "from-purple-400 to-pink-500" },
  { id: "bubble", title: "Bubble Match", desc: "Pop clusters vs AI, 3 levels", icon: <CircleDot className="h-6 w-6" />, grad: "from-cyan-400 to-violet-500" },
  { id: "trivia", title: "Question Marks", desc: "Trivia duel against an AI", icon: <HelpCircle className="h-6 w-6" />, grad: "from-indigo-400 to-cyan-500" },
  { id: "spy", title: "Hidden Spy", desc: "Take turns hunting spies", icon: <Eye className="h-6 w-6" />, grad: "from-purple-500 to-fuchsia-600" },
  { id: "finder", title: "Finder", desc: "AI gives clues, you find it", icon: <Search className="h-6 w-6" />, grad: "from-sky-400 to-violet-500" },
  { id: "brain", title: "Brain Boost", desc: "Sudoku with AI guide or race", icon: <Brain className="h-6 w-6" />, grad: "from-emerald-400 to-cyan-500" },
  { id: "hockey", title: "Air Hockey", desc: "Smart AI paddle, first to 7", icon: <Zap className="h-6 w-6" />, grad: "from-cyan-400 to-blue-600" },
  { id: "football", title: "Football", desc: "Penalty shootout vs AI", icon: <Volleyball className="h-6 w-6" />, grad: "from-green-400 to-teal-600" },
  { id: "cake", title: "Cake Create", desc: "Decorate, AIs judge it", icon: <CakeIcon className="h-6 w-6" />, grad: "from-pink-400 to-fuchsia-500" },
  { id: "ttt", title: "Tic-Tac-Toe", desc: "Unbeatable minimax AI", icon: <Hash className="h-6 w-6" />, grad: "from-violet-400 to-pink-500" },
  { id: "memory", title: "Memory Match", desc: "Find pairs before the AI", icon: <Layers className="h-6 w-6" />, grad: "from-blue-400 to-purple-600" },
];

export const GAMES_3D: Game3DEntry[] = [
  { id: "freefire", title: "Free Fire", desc: "Your squad vs bot army", icon: <Skull className="h-6 w-6" />, grad: "from-rose-500 to-violet-600", engine: "shooter", mode: "freefire", squad: true },
  { id: "boss", title: "Boss Battle", desc: "Squad vs the MEGA BOT", icon: <Crown className="h-6 w-6" />, grad: "from-red-500 to-amber-500", engine: "shooter", mode: "boss", squad: true },
  { id: "zombie", title: "Zombie Survival", desc: "Hold off 8 waves together", icon: <Ghost className="h-6 w-6" />, grad: "from-lime-500 to-stone-800", engine: "shooter", mode: "zombie", squad: true },
  { id: "laser", title: "Laser Tag", desc: "Squad vs bots, first to 25", icon: <Sparkles className="h-6 w-6" />, grad: "from-pink-500 to-cyan-500", engine: "shooter", mode: "lasertag", squad: true },
  { id: "arena", title: "Shooting Arena", desc: "Targets + bot squads, 120s", icon: <Crosshair className="h-6 w-6" />, grad: "from-violet-500 to-indigo-700", engine: "shooter", mode: "shooting", squad: true },
  { id: "minecraft", title: "Minecraft 3D", desc: "Build with Jarvis · Build button", icon: <Pickaxe className="h-6 w-6" />, grad: "from-green-500 to-emerald-700", engine: "world", mode: "minecraft" },
  { id: "racing3d", title: "Racing 3D", desc: "Neon track vs AI cars", icon: <Car className="h-6 w-6" />, grad: "from-fuchsia-500 to-indigo-700", engine: "world", mode: "racing" },
  { id: "parkour", title: "Parkour Runner", desc: "Jump platforms vs AIs", icon: <Bike className="h-6 w-6" />, grad: "from-orange-300 to-pink-600", engine: "world", mode: "parkour" },
  { id: "space", title: "Space Explorer", desc: "Fly with AI wingmen", icon: <Rocket className="h-6 w-6" />, grad: "from-indigo-500 to-black", engine: "world", mode: "space" },
  { id: "bowling", title: "Bowling 3D", desc: "Strike it vs 3 AIs", icon: <Disc3 className="h-6 w-6" />, grad: "from-slate-300 to-violet-600", engine: "sports", mode: "bowling" },
  { id: "basketball", title: "Basketball 3D", desc: "Shootout vs 3 AIs", icon: <Trophy className="h-6 w-6" />, grad: "from-orange-400 to-rose-600", engine: "sports", mode: "basketball" },
  { id: "archery", title: "Archery 3D", desc: "Bullseyes in the wind", icon: <Target className="h-6 w-6" />, grad: "from-yellow-300 to-red-600", engine: "sports", mode: "archery" },
  { id: "snakes3d", title: "Snakes 3D", desc: "3D board & rolling dice", icon: <Dices className="h-6 w-6" />, grad: "from-lime-400 to-green-700", engine: "board", mode: "snakes" },
  { id: "football3d", title: "Football 3D", desc: "Penalties in a stadium", icon: <Volleyball className="h-6 w-6" />, grad: "from-green-400 to-teal-700", engine: "table", mode: "football" },
  { id: "hockey3d", title: "Hockey 3D", desc: "Air hockey table", icon: <Zap className="h-6 w-6" />, grad: "from-cyan-400 to-blue-700", engine: "table", mode: "hockey" },
  { id: "bubble3d", title: "Bubble 3D", desc: "Pop sphere clusters vs AI", icon: <CircleDot className="h-6 w-6" />, grad: "from-cyan-400 to-fuchsia-600", engine: "table", mode: "bubble" },
  { id: "spy3d", title: "Hidden Spy 3D", desc: "Maze hunt vs AI bot", icon: <Eye className="h-6 w-6" />, grad: "from-purple-500 to-slate-800", engine: "room", mode: "hiddenspy" },
  { id: "brain3d", title: "Brain Boost 3D", desc: "Memory cube sequences", icon: <Brain className="h-6 w-6" />, grad: "from-emerald-400 to-cyan-700", engine: "room", mode: "brain" },
  { id: "finder3d", title: "Finder 3D", desc: "Find objects from AI clues", icon: <Search className="h-6 w-6" />, grad: "from-sky-400 to-violet-700", engine: "room", mode: "finder" },
  { id: "quiz3d", title: "Quiz Room 3D", desc: "Answer pillars vs AIs", icon: <HelpCircle className="h-6 w-6" />, grad: "from-indigo-400 to-purple-700", engine: "room", mode: "quiz" },
  { id: "cake3d", title: "Cake 3D", desc: "Build & rate a 3D cake", icon: <CakeIcon className="h-6 w-6" />, grad: "from-pink-400 to-rose-600", engine: "room", mode: "cake" },
  { id: "tower", title: "Tower Defense", desc: "Defend with an AI builder", icon: <Shield className="h-6 w-6" />, grad: "from-violet-500 to-emerald-600", engine: "room", mode: "tower" },
];

export const findGame = (id: string): GameEntry | Game3DEntry | undefined => GAMES_2D.find((g) => g.id === id) ?? GAMES_3D.find((g) => g.id === id);
