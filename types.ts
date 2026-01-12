
export interface Vector {
  x: number;
  y: number;
}

export interface Entity {
  pos: Vector;
  width: number;
  height: number;
}

export interface Cloud extends Entity {
  speed: number;
  opacity: number;
  scale: number;
}

export interface Platform extends Entity {
  type: 'normal' | 'moving' | 'vanishing' | 'ice' | 'bouncy';
  moveRange?: number;
  startPos?: Vector;
  vanishingTime?: number; // Time until it disappears after contact
}

export interface Item extends Entity {
  type: 'banana' | 'golden_banana';
  collected: boolean;
}

export interface Checkpoint extends Entity {
  active: boolean;
  reached: boolean;
}

export interface Hazard extends Entity {
  type: 'spike' | 'enemy' | 'flying' | 'shooter' | 'bouncer' | 'spawner';
  direction?: number; 
  startX?: number;
  range?: number;
  fireTimer?: number;
  angle?: number;
  velY?: number; // Used for bouncer physics
  isChasing?: boolean;
  waitTimer?: number;
}

export interface Projectile extends Entity {
  vel: Vector;
  active: boolean;
}

export interface Particle {
  pos: Vector;
  vel: Vector;
  life: number;
  color: string;
  size: number;
}

export type Language = 'en' | 'pt';

export interface GameState {
  score: number;
  distance: number;
  highScore: number;
  gameOver: boolean;
  wisdom: string;
  loadingWisdom: boolean;
  lives: number;
  language: Language;
  sfxEnabled: boolean;
  bgmEnabled: boolean;
}
