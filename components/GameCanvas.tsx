
import React, { useRef, useEffect, useCallback } from 'react';
import { CANVAS_WIDTH, CANVAS_HEIGHT, GRAVITY, JUMP_FORCE, MOVE_SPEED, BANANA_COLORS, TRANSLATIONS } from '../constants';
import { Platform, Item, Hazard, Particle, Projectile, Checkpoint, Cloud, Vector, Language } from '../types';

interface TrailPart {
  pos: Vector;
  rotation: number;
  scaleX: number;
  scaleY: number;
  life: number;
}

interface GameCanvasProps {
  isActive: boolean;
  onGameOver: (score: number, distance: number) => void;
  onLifeUpdate: (lives: number) => void;
  onProgressUpdate: (score: number, distance: number) => void;
  language: Language;
  sfxEnabled: boolean;
  bgmEnabled: boolean;
}

const DASH_MULTIPLIER = 1.7;
const ENEMY_KILL_BOUNCE = -11;
const INVULNERABILITY_TIME = 100; // Frames of invulnerability
const PLATFORMS_PER_CHECKPOINT = 5;
const VANISH_DELAY = 60; 

type TutorialStep = 'welcome' | 'move' | 'jump' | 'dash' | 'hazard' | 'complete' | 'none';

const GameCanvas: React.FC<GameCanvasProps> = ({ isActive, onGameOver, onLifeUpdate, onProgressUpdate, language, sfxEnabled, bgmEnabled }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const requestRef = useRef<number>(0);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const ambientNodeRef = useRef<GainNode | null>(null);
  const bgmIntervalRef = useRef<number | null>(null);
  
  const gameRef = useRef({
    player: {
      pos: { x: 100, y: 100 },
      vel: { x: 0, y: 0 },
      width: 32,
      height: 48,
      onGround: false,
      rotation: 0,
      extraJumps: 1,
      scaleX: 1,
      scaleY: 1,
      isDashing: false,
      lives: 3,
      invulnerable: 0,
      coyoteTime: 0,
      groundType: 'normal' as Platform['type']
    },
    platforms: [] as Platform[],
    items: [] as Item[],
    hazards: [] as Hazard[],
    checkpoints: [] as Checkpoint[],
    projectiles: [] as Projectile[],
    particles: [] as Particle[],
    clouds: [] as Cloud[],
    trail: [] as TrailPart[],
    score: 0,
    distance: 0,
    bananasCollected: 0,
    cameraX: 0,
    cameraY: 0,
    targetCameraX: 0,
    targetCameraY: 0,
    screenShake: 0,
    damageOverlay: 0,
    impactFlash: 0,
    lastPlatformX: 0,
    lastCheckpointPos: { x: 100, y: 300 },
    platformsSinceLastCheckpoint: 0,
    keys: {} as Record<string, boolean>,
    jumpKeyWasDown: false,
    gameTime: 0,
    tutorialStep: 'welcome' as TutorialStep,
    tutorialCompleted: false,
    tutorialStepProgress: 0,
    mousePos: { x: 0, y: 0 },
    mouseDown: false,
    guidePos: { x: 400, y: 200 },
    guideBounce: 0,
    isDying: false
  });

  const initAudio = () => {
    if (!audioCtxRef.current) {
      audioCtxRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
    }
    if (audioCtxRef.current.state === 'suspended') {
      audioCtxRef.current.resume();
    }
  };

  const playSynthSound = (type: 'jump' | 'collect' | 'stomp' | 'hit' | 'dash' | 'checkpoint' | 'gold') => {
    if (!sfxEnabled) return;
    const ctx = audioCtxRef.current;
    if (!ctx) return;
    const masterGain = ctx.createGain();
    masterGain.connect(ctx.destination);

    switch (type) {
      case 'jump': {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(200, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(600, ctx.currentTime + 0.1);
        g.gain.setValueAtTime(0.1, ctx.currentTime);
        g.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.1);
        osc.connect(g);
        g.connect(masterGain);
        osc.start();
        osc.stop(ctx.currentTime + 0.1);
        break;
      }
      case 'collect': {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(880, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(1320, ctx.currentTime + 0.05);
        g.gain.setValueAtTime(0.05, ctx.currentTime);
        g.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.1);
        osc.connect(g);
        g.connect(masterGain);
        osc.start();
        osc.stop(ctx.currentTime + 0.1);
        break;
      }
      case 'gold': {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(440, ctx.currentTime);
        osc.frequency.setValueAtTime(660, ctx.currentTime + 0.05);
        osc.frequency.setValueAtTime(880, ctx.currentTime + 0.1);
        g.gain.setValueAtTime(0.1, ctx.currentTime);
        g.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.3);
        osc.connect(g);
        g.connect(masterGain);
        osc.start();
        osc.stop(ctx.currentTime + 0.3);
        break;
      }
      case 'stomp': {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(150, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(40, ctx.currentTime + 0.2);
        g.gain.setValueAtTime(0.2, ctx.currentTime);
        g.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.2);
        osc.connect(g);
        g.connect(masterGain);
        osc.start();
        osc.stop(ctx.currentTime + 0.2);
        break;
      }
      case 'hit': {
        const noise = ctx.createBufferSource();
        const bufferSize = ctx.sampleRate * 0.2;
        const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
        noise.buffer = buffer;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.2, ctx.currentTime);
        g.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.2);
        noise.connect(g);
        g.connect(masterGain);
        noise.start();
        break;
      }
      case 'dash': {
        const noise = ctx.createBufferSource();
        const bufferSize = ctx.sampleRate * 0.1;
        const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
        noise.buffer = buffer;
        const filter = ctx.createBiquadFilter();
        filter.type = 'highpass';
        filter.frequency.value = 1000;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.05, ctx.currentTime);
        g.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.1);
        noise.connect(filter);
        filter.connect(g);
        g.connect(masterGain);
        noise.start();
        break;
      }
      case 'checkpoint': {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        const notes = [523.25, 659.25, 783.99, 1046.50];
        notes.forEach((freq, i) => {
          osc.frequency.setValueAtTime(freq, ctx.currentTime + i * 0.1);
        });
        g.gain.setValueAtTime(0.1, ctx.currentTime);
        g.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.5);
        osc.connect(g);
        g.connect(masterGain);
        osc.start();
        osc.stop(ctx.currentTime + 0.5);
        break;
      }
    }
  };

  const startBGM = () => {
    if (!bgmEnabled) return;
    const ctx = audioCtxRef.current;
    if (!ctx) return;
    
    let step = 0;
    const tempo = 140; 
    const secondPerBeat = 60 / tempo;
    const noteLength = secondPerBeat * 0.5;

    const bassScale = [130.81, 98.00, 110.00, 87.31];
    const melodyScale = [261.63, 329.63, 392.00, 493.88];

    const playStep = () => {
        if (!isActive || gameRef.current.isDying || !bgmEnabled) return;

        const time = ctx.currentTime;
        const bassOsc = ctx.createOscillator();
        const bassGain = ctx.createGain();
        bassOsc.type = 'triangle';
        bassOsc.frequency.setValueAtTime(bassScale[Math.floor(step / 4) % bassScale.length], time);
        bassGain.gain.setValueAtTime(0.05, time);
        bassGain.gain.exponentialRampToValueAtTime(0.001, time + noteLength);
        bassOsc.connect(bassGain);
        bassGain.connect(ctx.destination);
        bassOsc.start(time);
        bassOsc.stop(time + noteLength);

        if (step % 2 === 0) {
            const melOsc = ctx.createOscillator();
            const melGain = ctx.createGain();
            melOsc.type = 'square';
            const noteIdx = (step % 8 === 0) ? 0 : (step % 4 === 0 ? 2 : Math.floor(Math.random() * 4));
            melOsc.frequency.setValueAtTime(melodyScale[noteIdx] * (step % 16 > 8 ? 2 : 1), time);
            melGain.gain.setValueAtTime(0.02, time);
            melGain.gain.exponentialRampToValueAtTime(0.001, time + noteLength * 0.5);
            melOsc.connect(melGain);
            melGain.connect(ctx.destination);
            melOsc.start(time);
            melOsc.stop(time + noteLength * 0.5);
        }

        if (step % 4 === 0) {
            const noise = ctx.createBufferSource();
            const buffer = ctx.createBuffer(1, ctx.sampleRate * 0.05, ctx.sampleRate);
            const data = buffer.getChannelData(0);
            for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
            noise.buffer = buffer;
            const noiseGain = ctx.createGain();
            noiseGain.gain.setValueAtTime(0.02, time);
            noiseGain.gain.exponentialRampToValueAtTime(0.001, time + 0.05);
            noise.connect(noiseGain);
            noiseGain.connect(ctx.destination);
            noise.start(time);
        }

        step = (step + 1) % 32;
        bgmIntervalRef.current = window.setTimeout(playStep, secondPerBeat * 500);
    };

    playStep();
  };

  const startAmbient = () => {
    const ctx = audioCtxRef.current;
    if (!ctx || ambientNodeRef.current) return;
    const bufferSize = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 400;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0.03, ctx.currentTime + 2);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start();
    ambientNodeRef.current = gain;
  };

  const stopAudio = () => {
    if (ambientNodeRef.current && audioCtxRef.current) {
      ambientNodeRef.current.gain.linearRampToValueAtTime(0, audioCtxRef.current.currentTime + 1);
      setTimeout(() => { ambientNodeRef.current = null; }, 1100);
    }
    if (bgmIntervalRef.current) {
        clearTimeout(bgmIntervalRef.current);
        bgmIntervalRef.current = null;
    }
  };

  useEffect(() => {
    if (bgmEnabled && isActive && !bgmIntervalRef.current) {
        initAudio(); startBGM();
    } else if (!bgmEnabled && bgmIntervalRef.current) {
        clearTimeout(bgmIntervalRef.current);
        bgmIntervalRef.current = null;
    }
  }, [bgmEnabled, isActive]);

  const createParticles = (x: number, y: number, color: string, count: number, speedScale: number = 1) => {
    for (let i = 0; i < count; i++) {
      gameRef.current.particles.push({
        pos: { x, y },
        vel: { 
          x: (Math.random() - 0.5) * 12 * speedScale, 
          y: (Math.random() - 0.5) * 12 * speedScale 
        },
        life: 1.0,
        color,
        size: Math.random() * 6 + 2
      });
    }
  };

  const addShake = (amount: number) => {
    gameRef.current.screenShake = Math.max(gameRef.current.screenShake, amount);
  };

  const resetPlayerAtCheckpoint = () => {
    const g = gameRef.current;
    
    // RESTORE PLATFORMS LOGIC:
    // Reset any platforms that were in the process of vanishing
    g.platforms.forEach(p => {
        if (p.type === 'vanishing') {
            p.vanishingTime = undefined;
        }
    });

    // We keep existing platforms behind the checkpoint to avoid gaps if the player retreats
    // but we clear future ones to ensure a fresh, consistent path from the checkpoint
    g.platforms = g.platforms.filter(p => p.pos.x < g.lastCheckpointPos.x + 100);
    
    // Reset generation anchor so generateLevelContent() fills the path correctly
    let maxEndX = 0;
    g.platforms.forEach(p => maxEndX = Math.max(maxEndX, p.pos.x + p.width));
    g.lastPlatformX = maxEndX;

    // Safety: ensure there's at least one normal platform under the player
    const hasPlatformUnder = g.platforms.some(p => 
        g.lastCheckpointPos.x >= p.pos.x && 
        g.lastCheckpointPos.x <= p.pos.x + p.width
    );
    if (!hasPlatformUnder) {
        g.platforms.push({
            pos: { x: g.lastCheckpointPos.x - 50, y: g.lastCheckpointPos.y + 50 },
            width: 200,
            height: 40,
            type: 'normal'
        });
        g.lastPlatformX = Math.max(g.lastPlatformX, g.lastCheckpointPos.x + 150);
    }

    g.player.pos = { ...g.lastCheckpointPos };
    g.player.vel = { x: 0, y: 0 };
    g.player.rotation = 0;
    g.player.extraJumps = 1;
    g.player.onGround = false;
    g.player.coyoteTime = 0;
    g.player.isDashing = false;
    g.player.invulnerable = INVULNERABILITY_TIME;
    g.trail = [];
    g.projectiles = [];
    
    // SNAP CAMERA INSTANTLY ON RESPAWN
    g.cameraX = g.player.pos.x - CANVAS_WIDTH * 0.25;
    g.targetCameraX = g.cameraX;
    g.cameraY = g.player.pos.y - CANVAS_HEIGHT * 0.4;
    g.targetCameraY = g.cameraY;

    addShake(15);
    g.impactFlash = 0.5;
    createParticles(g.player.pos.x + 16, g.player.pos.y + 24, BANANA_COLORS.primary, 30, 1.2);
  };

  const handleDeath = useCallback(() => {
    const g = gameRef.current;
    if (g.player.invulnerable > 0 || g.isDying) return false;
    playSynthSound('hit');
    
    if (!g.tutorialCompleted) {
        resetPlayerAtCheckpoint();
        return false;
    }

    g.player.lives--;
    onLifeUpdate(g.player.lives);
    g.damageOverlay = 1.0;

    if (g.player.lives <= 0) {
      g.isDying = true;
      g.player.vel = { x: (Math.random() - 0.5) * 10, y: -16 };
      addShake(35);
      g.impactFlash = 0.7;
      createParticles(g.player.pos.x + 16, g.player.pos.y + 24, '#ef4444', 40, 1.4);
      stopAudio();
      return true;
    } else {
      resetPlayerAtCheckpoint();
      return false;
    }
  }, [onLifeUpdate]);

  const generateLevelContent = useCallback(() => {
    const g = gameRef.current;
    if (!g.tutorialCompleted) {
        if (g.platforms.length === 0) {
            g.platforms.push({ pos: { x: -500, y: 420 }, width: 4000, height: 200, type: 'normal' });
            g.lastPlatformX = 3500;
            g.lastCheckpointPos = { x: 100, y: 300 };
        }
        return;
    }

    const difficulty = Math.min(5, 1 + Math.floor(g.distance / 500));
    const isSecret = g.bananasCollected >= 1000;

    if (g.lastPlatformX < g.cameraX + CANVAS_WIDTH + 800) {
      const typeRand = Math.random();
      let type: Platform['type'] = 'normal';
      
      if (g.distance > 50) {
        if (typeRand < 0.12) type = 'vanishing';
        else if (typeRand < 0.24) type = 'moving';
        else if (typeRand < 0.36) type = 'ice';
        else if (typeRand < 0.48) type = 'bouncy';
      }

      const maxSpacing = 350 + (isSecret ? 50 : 0);
      const spacing = 100 + Math.random() * (maxSpacing - 100); 
      const width = type === 'vanishing' ? 80 + Math.random() * 40 : 
                    type === 'bouncy' ? 60 + Math.random() * 30 : (isSecret ? 200 : 150) + Math.random() * 200;
      
      const lastPlatform = g.platforms[g.platforms.length - 1];
      const lastY = lastPlatform ? lastPlatform.pos.y : 300;
      let y = lastY + (Math.random() - 0.5) * 200;
      y = Math.max(100, Math.min(500, y)); 
      
      const x = Math.max(g.lastPlatformX, g.cameraX) + spacing;

      if (spacing > 300) {
        const breadcrumbCount = Math.floor(spacing / 120);
        for (let j = 1; j <= breadcrumbCount; j++) {
            const t = j / (breadcrumbCount + 1);
            const bx = x - spacing + spacing * t;
            const by = lastY - Math.sin(t * Math.PI) * 120 + (y - lastY) * t;
            g.items.push({ pos: { x: bx, y: by }, width: 25, height: 25, type: 'banana', collected: false });
        }
      }

      const platform: Platform = { pos: { x, y }, width, height: 40, type };
      if (type === 'moving') { platform.startPos = { x, y }; platform.moveRange = 100 + Math.random() * 100; }
      g.platforms.push(platform);
      g.platformsSinceLastCheckpoint++;

      if (g.platformsSinceLastCheckpoint >= PLATFORMS_PER_CHECKPOINT && type === 'normal') {
        g.checkpoints.push({ pos: { x: x + width/2 - 20, y: y - 100 }, width: 40, height: 100, reached: false, active: false });
        g.platformsSinceLastCheckpoint = 0;
      }

      if (type !== 'vanishing' && type !== 'bouncy' && width > 60) {
        const hazardRand = Math.random();
        const hazardChance = 0.3 + (difficulty * 0.08);
        if (hazardRand < hazardChance) {
            const enemyTypeRand = Math.random();
            if (enemyTypeRand < 0.15) g.hazards.push({ pos: { x: x + width/2 - 15, y: y - 25 }, width: 30, height: 25, type: 'spike' });
            else if (enemyTypeRand < 0.35) {
                const range = width - 40;
                const startX = x + 10;
                g.hazards.push({ pos: { x: startX, y: y - 40 }, width: 40, height: 40, type: 'enemy', direction: 1, startX, range });
            } 
            else if (enemyTypeRand < 0.50) {
                const range = width - 40;
                const startX = x + 10;
                g.hazards.push({ pos: { x: startX, y: y - 40 }, width: 40, height: 40, type: 'bouncer', direction: 1, startX, range, velY: 0 });
            }
            else if (enemyTypeRand < 0.65 && g.distance > 100) {
                const flyY = y - 100 - Math.random() * 100;
                g.hazards.push({ pos: { x: x, y: flyY }, width: 40, height: 40, type: 'flying', direction: 1, startX: x - 50, range: width + 100 });
            } 
            else if (enemyTypeRand < 0.80 && g.distance > 200) g.hazards.push({ pos: { x: x + width/2 - 25, y: y - 50 }, width: 50, height: 50, type: 'spawner', fireTimer: 900 });
            else if (g.distance > 300) g.hazards.push({ pos: { x: x + width - 50, y: y - 50 }, width: 50, height: 50, type: 'shooter', fireTimer: 100 - (difficulty * 10) });
        }
      }

      const itemChance = isSecret ? 0.5 : 0.2;
      if (Math.random() < itemChance) {
          const isGolden = Math.random() > (isSecret ? 0.7 : 0.94);
          g.items.push({ pos: { x: x + width / 2 - 15, y: y - 70 }, width: 30, height: 30, type: isGolden ? 'golden_banana' : 'banana', collected: false });
      }
      g.lastPlatformX = x + width;
    }

    const cleanupX = g.cameraX - 1200;
    g.platforms = g.platforms.filter(p => p.pos.x + p.width > cleanupX);
    g.items = g.items.filter(i => !i.collected && i.pos.x + i.width > cleanupX);
    g.hazards = g.hazards.filter(h => h.pos.x + h.width > cleanupX);
    g.checkpoints = g.checkpoints.filter(c => c.pos.x + c.width > cleanupX);
    g.particles = g.particles.filter(p => p.life > 0);
    g.projectiles = g.projectiles.filter(p => p.active && p.pos.x > cleanupX && p.pos.x < g.cameraX + CANVAS_WIDTH + 500);
  }, []);

  const update = useCallback(() => {
    const g = gameRef.current;
    if (!isActive) return;
    const { player, keys } = g;
    if (g.isDying) {
      player.pos.x += player.vel.x; player.pos.y += player.vel.y; player.vel.y += GRAVITY * 0.7; player.rotation += 0.4; 
      g.targetCameraY = (player.pos.y - CANVAS_HEIGHT * 0.5);
      g.cameraY += (g.targetCameraY - g.cameraY) * 0.05;
      if (g.gameTime % 3 === 0) createParticles(player.pos.x + 16, player.pos.y + 24, BANANA_COLORS.secondary, 2, 0.4);
      if (player.pos.y > CANVAS_HEIGHT + 600) { onGameOver(g.score, g.distance); return; }
      g.gameTime++; draw(); requestRef.current = requestAnimationFrame(update); return;
    }

    g.gameTime++;
    g.guideBounce = Math.sin(g.gameTime * 0.05) * 10;
    if (g.tutorialStepProgress < 1) g.tutorialStepProgress += 0.05;

    if (!g.tutorialCompleted) {
        if (g.tutorialStep === 'welcome') { if (g.gameTime > 120) { g.tutorialStep = 'move'; g.tutorialStepProgress = 0; } } 
        else if (g.tutorialStep === 'move') { if (keys['ArrowRight'] || keys['d'] || keys['ArrowLeft'] || keys['a']) { g.tutorialStep = 'jump'; g.tutorialStepProgress = 0; } } 
        else if (g.tutorialStep === 'jump') { if (!player.onGround && player.vel.y < 0) { g.tutorialStep = 'dash'; g.tutorialStepProgress = 0; } } 
        else if (g.tutorialStep === 'dash') { if (player.isDashing) { g.tutorialStep = 'hazard'; g.tutorialStepProgress = 0; g.hazards.push({ pos: { x: player.pos.x + 400, y: 380 }, width: 40, height: 40, type: 'enemy', direction: 1, startX: player.pos.x + 350, range: 100 }); } } 
        else if (g.tutorialStep === 'hazard') { if (g.hazards.length === 0) { g.tutorialStep = 'complete'; g.tutorialStepProgress = 0; } } 
        else if (g.tutorialStep === 'complete') { if (g.tutorialStepProgress >= 0.99) { g.tutorialCompleted = true; g.tutorialStep = 'none'; } }
        if (g.mouseDown) {
            const skipRect = { x: CANVAS_WIDTH - 200, y: 20, w: 180, h: 50 };
            if (g.mousePos.x > skipRect.x && g.mousePos.x < skipRect.x + skipRect.w && g.mousePos.y > skipRect.y && g.mousePos.y < skipRect.y + skipRect.h) {
                g.tutorialCompleted = true; g.tutorialStep = 'none'; g.hazards = []; g.mouseDown = false; createParticles(g.player.pos.x, g.player.pos.y, BANANA_COLORS.primary, 20);
            }
        }
    }

    if (player.invulnerable > 0) player.invulnerable--;
    if (g.damageOverlay > 0) g.damageOverlay -= 0.04;
    if (g.impactFlash > 0) g.impactFlash -= 0.1;

    let speed = MOVE_SPEED;
    if (player.onGround && player.groundType === 'ice') speed *= 0.8; 
    const dashInput = !!keys['Shift'] && (keys['ArrowRight'] || keys['d'] || keys['ArrowLeft'] || keys['a']);
    if (dashInput && !player.isDashing) playSynthSound('dash');
    player.isDashing = dashInput;
    if (player.isDashing) {
      speed *= DASH_MULTIPLIER;
      if (g.gameTime % 3 === 0) g.trail.push({ pos: { ...player.pos }, rotation: player.rotation, scaleX: player.scaleX, scaleY: player.scaleY, life: 1.0 });
    }
    g.trail.forEach(t => t.life -= 0.05);
    g.trail = g.trail.filter(t => t.life > 0);
    g.particles.forEach(p => { p.pos.x += p.vel.x; p.pos.y += p.vel.y; p.vel.y += 0.2; p.life -= 0.02; });

    const horizontalInput = (keys['ArrowLeft'] || keys['a'] ? -1 : 0) + (keys['ArrowRight'] || keys['d'] ? 1 : 0);
    if (horizontalInput !== 0) {
        player.vel.x += horizontalInput * (player.onGround && player.groundType === 'ice' ? 0.2 : speed * 0.2);
        player.vel.x = Math.max(-speed, Math.min(speed, player.vel.x));
    } else player.vel.x *= (player.onGround && player.groundType === 'ice' ? 0.98 : 0.85);

    if (player.invulnerable <= 0 && player.pos.x < g.cameraX) { player.pos.x = g.cameraX; player.vel.x = Math.max(0, player.vel.x); }
    if (g.screenShake > 0) g.screenShake *= 0.9; 

    const jumpPressed = !!(keys[' '] || keys['ArrowUp'] || keys['w']);
    if (jumpPressed && !g.jumpKeyWasDown) {
      initAudio();
      if (player.onGround || player.coyoteTime > 0) {
        playSynthSound('jump');
        player.vel.y = JUMP_FORCE; player.onGround = false; player.coyoteTime = 0; player.extraJumps = 1;
        createParticles(player.pos.x + player.width/2, player.pos.y + player.height, '#ffffff', 15, 0.4);
      } else if (player.extraJumps > 0) {
        playSynthSound('jump');
        player.vel.y = JUMP_FORCE; player.extraJumps = 0; player.rotation += Math.PI * 2; 
        addShake(6); createParticles(player.pos.x + player.width/2, player.pos.y + player.height/2, BANANA_COLORS.primary, 18, 0.6);
      }
    }
    g.jumpKeyWasDown = jumpPressed;
    player.vel.y += GRAVITY; player.pos.x += player.vel.x; player.pos.y += player.vel.y;
    if (player.onGround) player.coyoteTime = 8; else if (player.coyoteTime > 0) player.coyoteTime--;

    g.platforms = g.platforms.filter(p => {
        if (p.type === 'moving' && p.startPos && p.moveRange) {
            const offset = Math.sin(g.gameTime * 0.02) * p.moveRange;
            const oldX = p.pos.x; p.pos.x = p.startPos.x + offset;
            if (player.onGround && Math.abs(player.pos.y + player.height - p.pos.y) < 10 && player.pos.x + player.width > p.pos.x && player.pos.x < p.pos.x + p.width) player.pos.x += (p.pos.x - oldX);
        }
        if (p.type === 'vanishing' && p.vanishingTime !== undefined) { p.vanishingTime--; if (p.vanishingTime <= 0) return false; }
        return true;
    });

    player.onGround = false;
    for (const p of g.platforms) {
      if (player.pos.x + player.width - 8 > p.pos.x && player.pos.x + 8 < p.pos.x + p.width && player.pos.y + player.height > p.pos.y && player.pos.y + player.height < p.pos.y + p.height + player.vel.y + 12 && player.vel.y >= 0) {
        if (p.type === 'bouncy') { playSynthSound('jump'); player.vel.y = JUMP_FORCE * 1.5; player.scaleY = 0.3; player.scaleX = 1.7; addShake(10); createParticles(player.pos.x + player.width/2, p.pos.y, '#f87171', 20, 0.5); }
        else {
            if (player.vel.y > 2) { 
                const count = Math.floor(player.vel.y * 1.5); createParticles(player.pos.x + player.width/2, p.pos.y, '#ffffffcc', count, 0.3);
                if (player.vel.y > 10) { player.scaleY = 0.4; player.scaleX = 1.6; addShake(player.vel.y * 0.8); g.impactFlash = 0.3; }
            }
            player.pos.y = p.pos.y - player.height; player.vel.y = 0; player.onGround = true; player.groundType = p.type; player.extraJumps = 1;
            if (p.type === 'vanishing' && p.vanishingTime === undefined) p.vanishingTime = VANISH_DELAY;
        }
      }
    }

    const difficulty = Math.min(5, 1 + Math.floor(g.distance / 500));
    const nextHazards: Hazard[] = [];
    let hHit = false;
    for (const h of g.hazards) {
      if (h.type === 'enemy' && h.startX !== undefined && h.range !== undefined) { 
        const eSpeed = 2 + (difficulty * 0.2);
        const dx = (player.pos.x + player.width/2) - (h.pos.x + h.width/2);
        const dy = (player.pos.y + player.height/2) - (h.pos.y + h.height/2);
        const dist = Math.abs(dx);
        if (dist < 250 && Math.abs(dy) < 120) {
          h.isChasing = true; const chaseDir = dx > 0 ? 1 : -1; h.direction = chaseDir; h.pos.x += chaseDir * eSpeed * 1.5;
          const limit = h.range + 100; if (h.pos.x < h.startX - 50) h.pos.x = h.startX - 50; if (h.pos.x > h.startX + limit) h.pos.x = h.startX + limit;
        } else {
          h.isChasing = false; if (h.waitTimer && h.waitTimer > 0) h.waitTimer--; else { h.pos.x += (h.direction || 1) * eSpeed; if (h.pos.x > h.startX + h.range || h.pos.x < h.startX) { h.direction = -(h.direction || 1); h.waitTimer = 40; } }
        }
      } else if (h.type === 'bouncer' && h.startX !== undefined && h.range !== undefined) {
        const eSpeed = 1.5 + (difficulty * 0.2); h.pos.x += (h.direction || 1) * eSpeed; if (h.pos.x > h.startX + h.range || h.pos.x < h.startX) h.direction = -(h.direction || 1); 
        if (h.velY === undefined) h.velY = 0; h.velY += GRAVITY * 0.6; h.pos.y += h.velY;
        for (const p of g.platforms) if (h.pos.x + h.width > p.pos.x && h.pos.x < p.pos.x + p.width && h.pos.y + h.height > p.pos.y && h.pos.y + h.height < p.pos.y + p.height + h.velY + 5 && h.velY >= 0) { h.pos.y = p.pos.y - h.height; h.velY = -8 - Math.random() * 4; createParticles(h.pos.x + h.width/2, p.pos.y, '#3b82f644', 5, 0.2); }
      } else if (h.type === 'spawner' && h.fireTimer !== undefined) {
        if (h.pos.x > g.cameraX - 100 && h.pos.x < g.cameraX + CANVAS_WIDTH + 100) {
          h.fireTimer--; if (h.fireTimer <= 0) { h.fireTimer = 900; nextHazards.push({ pos: { x: h.pos.x, y: h.pos.y - 30 }, width: 30, height: 30, type: 'flying', direction: -1, startX: h.pos.x - 200, range: 400 }); createParticles(h.pos.x + 25, h.pos.y, '#84cc16', 15, 0.6); addShake(2); }
        }
      } else if (h.type === 'flying' && h.startX !== undefined && h.range !== undefined) {
        const fSpeed = 3 + (difficulty * 0.3); h.pos.x += (h.direction || 1) * fSpeed; if (h.pos.x > h.startX + h.range || h.pos.x < h.startX) h.direction = -(h.direction || 1); h.pos.y += Math.sin(g.gameTime * 0.05) * 2.5; 
        if (g.gameTime % 10 === 0) createParticles(h.pos.x + 20, h.pos.y + 20, '#ef444455', 1, 0.2);
      } else if (h.type === 'shooter' && h.fireTimer !== undefined) {
        h.fireTimer--; if (h.fireTimer <= 0 && h.pos.x < g.cameraX + CANVAS_WIDTH + 100) { h.fireTimer = Math.max(40, 110 - (difficulty * 10)); g.projectiles.push({ pos: { x: h.pos.x, y: h.pos.y + 10 }, width: 22, height: 22, vel: { x: -(7 + difficulty * 0.5), y: 0 }, active: true }); createParticles(h.pos.x, h.pos.y + 25, '#451a03', 15, 0.6); addShake(2); }
      }
      const isColliding = player.pos.x + 8 < h.pos.x + h.width && player.pos.x + player.width - 8 > h.pos.x && player.pos.y + 8 < h.pos.y + h.height && player.pos.y + player.height - 8 > h.pos.y;
      if (isColliding) {
        const canStomp = (h.type === 'enemy' || h.type === 'flying' || h.type === 'shooter' || h.type === 'bouncer' || h.type === 'spawner') && player.vel.y > 0 && player.pos.y + player.height < h.pos.y + 25;
        if (canStomp) { playSynthSound('stomp'); player.vel.y = ENEMY_KILL_BOUNCE; player.extraJumps = 1; g.score += (h.type === 'shooter' || h.type === 'spawner') ? 60 : 30; addShake(12); const pColor = h.type === 'flying' ? '#ef4444' : (h.type === 'shooter' || h.type === 'spawner' ? '#451a03' : '#a855f7'); if (h.type === 'bouncer') createParticles(h.pos.x + h.width/2, h.pos.y + h.height/2, '#3b82f6', 30, 0.8); else createParticles(h.pos.x + h.width/2, h.pos.y + h.height/2, pColor, 30, 0.8); continue; } 
        else if (player.invulnerable <= 0) { hHit = true; addShake(20); }
      }
      nextHazards.push(h);
    }
    g.hazards = nextHazards;

    for (const proj of g.projectiles) {
      if (!proj.active) continue;
      proj.pos.x += proj.vel.x; proj.pos.y += proj.vel.y;
      if (player.pos.x + 8 < proj.pos.x + proj.width && player.pos.x + player.width - 8 > proj.pos.x && player.pos.y + 8 < proj.pos.y + proj.height && player.pos.y + player.height - 8 > proj.pos.y && player.invulnerable <= 0) { proj.active = false; hHit = true; addShake(20); }
    }
    if (hHit && handleDeath()) return;

    for (const i of g.items) {
      if (!i.collected && player.pos.x + player.width > i.pos.x && player.pos.x < i.pos.x + i.width && player.pos.y + player.height > i.pos.y && player.pos.y < i.pos.y + i.height) {
        i.collected = true; const prevPhase = g.bananasCollected < 1000;
        if (i.type === 'golden_banana') { playSynthSound('gold'); g.score += 100; g.bananasCollected += 10; } 
        else { playSynthSound('collect'); g.score += 20; g.bananasCollected += 1; }
        if (prevPhase && g.bananasCollected >= 1000) { playSynthSound('checkpoint'); g.impactFlash = 1.0; addShake(50); createParticles(player.pos.x, player.pos.y, '#ffffff', 100, 2); }
        if (i.type === 'golden_banana') addShake(15); createParticles(i.pos.x + 15, i.pos.y + 15, i.type === 'golden_banana' ? '#fbbf24' : '#facc15', 20, 0.8);
      }
    }

    for (const cp of g.checkpoints) if (!cp.reached && player.pos.x + player.width > cp.pos.x && player.pos.x < cp.pos.x + cp.width && player.pos.y + player.height > cp.pos.y && player.pos.y < cp.pos.y + cp.height) { playSynthSound('checkpoint'); cp.reached = true; cp.active = true; g.lastCheckpointPos = { x: cp.pos.x, y: cp.pos.y + 50 }; addShake(18); g.impactFlash = 0.4; createParticles(cp.pos.x, cp.pos.y, '#ffffff', 30, 2); }

    const lookAheadX = player.vel.x * 15;
    const rawTargetX = player.pos.x - CANVAS_WIDTH * 0.25 + lookAheadX;
    g.targetCameraX = Math.max(g.cameraX, rawTargetX);
    
    const rawTargetY = player.pos.y - CANVAS_HEIGHT * 0.4;
    g.targetCameraY = Math.max(-200, Math.min(600, rawTargetY));

    const lerpFactorX = player.isDashing ? 0.15 : 0.08;
    g.cameraX += (g.targetCameraX - g.cameraX) * lerpFactorX;
    g.cameraY += (g.targetCameraY - g.cameraY) * 0.08;

    g.distance = Math.max(g.distance, (player.pos.x - 100) / 10);
    player.scaleY += (1 - player.scaleY) * 0.15; player.scaleX += (1 - player.scaleX) * 0.15;
    if (g.gameTime % 5 === 0) onProgressUpdate(g.score, g.distance);
    generateLevelContent();
    if (player.pos.y > CANVAS_HEIGHT + 400) if (handleDeath()) return;
    draw(); requestRef.current = requestAnimationFrame(update);
  }, [isActive, generateLevelContent, handleDeath, onProgressUpdate]);

  const drawKey = (ctx: CanvasRenderingContext2D, x: number, y: number, key: string, pressed: boolean) => {
    ctx.save(); ctx.fillStyle = pressed ? '#ffffff' : '#e5e7eb'; ctx.strokeStyle = '#4b5563'; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect(x, y, 35, 35, 6); ctx.fill(); ctx.stroke(); ctx.fillStyle = pressed ? BANANA_COLORS.secondary : '#4b5563'; ctx.font = 'bold 16px Arial'; ctx.textAlign = 'center'; ctx.fillText(key, x + 17.5, y + 24); ctx.restore();
  };

  const drawTutorialPrompt = (ctx: CanvasRenderingContext2D) => {
    const g = gameRef.current; if (g.tutorialCompleted) return;
    ctx.save(); ctx.globalAlpha = g.tutorialStepProgress; ctx.fillStyle = 'rgba(0,0,0,0.15)'; ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    const t = TRANSLATIONS[language];
    let mainText = ""; let subText = ""; let keysToShow: string[] = [];
    switch(g.tutorialStep) {
        case 'welcome': mainText = t.tut_welcome; subText = t.ready; break;
        case 'move': mainText = t.tut_move; keysToShow = ['A', 'D']; break;
        case 'jump': mainText = t.tut_jump; subText = t.tut_jump_sub; keysToShow = ['W', 'SPACE']; break;
        case 'dash': mainText = t.tut_dash; subText = t.tut_dash_sub; keysToShow = ['SHIFT']; break;
        case 'hazard': mainText = t.tut_hazard; subText = t.tut_hazard_sub; break;
        case 'complete': mainText = t.tut_complete; subText = t.tut_complete_sub; break;
    }
    const gx = 100, gy = 100 + g.guideBounce;
    ctx.fillStyle = BANANA_COLORS.primary; ctx.beginPath(); ctx.ellipse(gx, gy, 20, 30, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'white'; ctx.beginPath(); ctx.arc(gx-8, gy-5, 4, 0, Math.PI*2); ctx.arc(gx+8, gy-5, 4, 0, Math.PI*2); ctx.fill();
    ctx.fillStyle = 'black'; ctx.beginPath(); ctx.arc(gx-8, gy-5, 2, 0, Math.PI*2); ctx.arc(gx+8, gy-5, 2, 0, Math.PI*2); ctx.fill();
    ctx.strokeStyle = 'black'; ctx.beginPath(); ctx.arc(gx, gy+5, 8, 0, Math.PI); ctx.stroke();
    const bx = 140, by = 40, bw = 520, bh = 110;
    ctx.fillStyle = 'white'; ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 20); ctx.fill();
    ctx.beginPath(); ctx.moveTo(bx, by + 30); ctx.lineTo(bx - 20, by + 40); ctx.lineTo(bx, by + 50); ctx.fill();
    ctx.fillStyle = BANANA_COLORS.accent; ctx.font = 'bold 22px Fredoka One'; ctx.textAlign = 'left'; ctx.fillText(mainText, bx + 30, by + 40);
    ctx.fillStyle = '#4b5563'; ctx.font = '14px Fredoka One'; ctx.fillText(subText, bx + 30, by + 75);
    keysToShow.forEach((k, i) => { const pressed = g.keys[k.toLowerCase()] || g.keys[k] || (k === 'SPACE' && g.keys[' ']); drawKey(ctx, bx + 30 + (i * 45), by + bh - 40, k, !!pressed); });
    const skipRect = { x: CANVAS_WIDTH - 200, y: 20, w: 180, h: 50 };
    const hovered = g.mousePos.x > skipRect.x && g.mousePos.x < skipRect.x + skipRect.w && g.mousePos.y > skipRect.y && g.mousePos.y < skipRect.y + skipRect.h;
    if (hovered && canvasRef.current) canvasRef.current.style.cursor = 'pointer'; else if (canvasRef.current) canvasRef.current.style.cursor = 'default';
    ctx.save(); ctx.translate(skipRect.x + skipRect.w/2, skipRect.y + skipRect.h/2); if (hovered) ctx.scale(1.05, 1.05);
    ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.roundRect(-skipRect.w/2, -skipRect.h/2 + 4, skipRect.w, skipRect.h, 16); ctx.fill();
    ctx.fillStyle = hovered ? BANANA_COLORS.secondary : '#374151'; ctx.beginPath(); ctx.roundRect(-skipRect.w/2, -skipRect.h/2, skipRect.w, skipRect.h, 16); ctx.fill();
    ctx.strokeStyle = BANANA_COLORS.primary; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = 'white'; ctx.font = 'bold 16px Fredoka One'; ctx.textAlign = 'center'; ctx.fillText(t.skip, 0, 6); ctx.restore(); ctx.restore();
  };

  const drawEnemy = (ctx: CanvasRenderingContext2D, h: Hazard, time: number) => {
    ctx.save(); ctx.translate(h.pos.x + h.width/2, h.pos.y + h.height/2);
    if (h.type === 'enemy') {
      const isChasing = !!h.isChasing; const squish = Math.sin(time * (isChasing ? 0.2 : 0.1)) * (isChasing ? 0.15 : 0.1); const hop = Math.abs(Math.sin(time * (isChasing ? 0.3 : 0.15))) * (isChasing ? 8 : 4);
      ctx.translate(0, -hop); ctx.scale(1 + squish, 1 - squish);
      ctx.fillStyle = isChasing ? '#9333ea' : '#7e22ce'; ctx.beginPath(); ctx.arc(0, 0, 18, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = isChasing ? '#6b21a8' : '#4c1d95'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = isChasing ? '#ef4444' : 'white'; ctx.beginPath(); ctx.arc(-7, -4, 5, 0, Math.PI * 2); ctx.arc(7, -4, 5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'black'; const eyeDir = (h.direction || 1) * 2; ctx.beginPath(); ctx.arc(-7 + eyeDir, -4, 2, 0, Math.PI * 2); ctx.arc(7 + eyeDir, -4, 2, 0, Math.PI * 2); ctx.fill();
      if (isChasing) { ctx.strokeStyle = 'black'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-11, -10); ctx.lineTo(-3, -7); ctx.moveTo(11, -10); ctx.lineTo(3, -7); ctx.stroke(); }
    } else if (h.type === 'bouncer') {
      const squish = Math.abs(Math.sin(time * 0.2)) * 0.15; ctx.scale(1 + squish, 1 - squish);
      ctx.fillStyle = '#3b82f6'; ctx.beginPath(); ctx.arc(0, 0, 18, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#1e3a8a'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = 'white'; ctx.beginPath(); ctx.arc(-7, -4, 6, 0, Math.PI * 2); ctx.arc(7, -4, 6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'black'; ctx.beginPath(); ctx.arc(-7, -4, 3, 0, Math.PI * 2); ctx.arc(7, -4, 3, 0, Math.PI * 2); ctx.fill();
    } else if (h.type === 'spawner') {
      const rumble = Math.sin(time * 0.3) * 2; ctx.translate(rumble, 0);
      ctx.fillStyle = '#fbbf24'; ctx.beginPath(); ctx.roundRect(-22, -22, 44, 44, 12); ctx.fill(); ctx.strokeStyle = '#b45309'; ctx.lineWidth = 2; ctx.stroke();
      ctx.strokeStyle = '#b4530944'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(-22, -10); ctx.lineTo(22, -10); ctx.moveTo(-22, 10); ctx.lineTo(22, 10); ctx.stroke();
      ctx.fillStyle = '#451a03'; ctx.beginPath(); ctx.ellipse(0, 0, 12, 16, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#22c55e'; ctx.beginPath(); ctx.moveTo(-10, -22); ctx.lineTo(0, -42); ctx.lineTo(10, -22); ctx.fill();
    } else if (h.type === 'flying') {
      const wingAngle = Math.sin(time * 0.4) * 0.8; ctx.fillStyle = '#fef08a'; ctx.save(); ctx.rotate(wingAngle); ctx.fillRect(10, -8, 22, 12); ctx.restore(); ctx.save(); ctx.rotate(-wingAngle); ctx.fillRect(-32, -8, 22, 12); ctx.restore();
      ctx.fillStyle = '#ef4444'; ctx.beginPath(); ctx.arc(0, 0, 16, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#22c55e'; ctx.fillRect(-4, -18, 8, 8); 
      ctx.fillStyle = '#fde68a'; for(let i=0; i<4; i++) ctx.fillRect(-6 + i*4, -2 + (i%2)*4, 2, 2);
    } else if (h.type === 'shooter') {
      const isFiringSoon = (h.fireTimer || 0) < 20; const recoil = Math.max(0, (h.fireTimer || 0) > 80 ? (100 - h.fireTimer!) * 2 : 0);
      ctx.translate(recoil, 0); ctx.fillStyle = isFiringSoon ? '#b91c1c' : '#451a03'; ctx.beginPath(); ctx.roundRect(-22, -18, 44, 36, 8); ctx.fill();
      ctx.fillStyle = '#2d0a01'; ctx.beginPath(); ctx.arc(-12, 0, 18, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = isFiringSoon ? '#facc15' : '#000'; ctx.beginPath(); ctx.arc(-24, 0, 10, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#1e1b4b'; ctx.fillRect(-10, 15, 20, 10);
    }
    ctx.restore();
  };

  const drawPlayerPart = (ctx: CanvasRenderingContext2D, pos: Vector, rotation: number, scaleX: number, scaleY: number, color: string, alpha: number = 1.0) => {
    const pl = gameRef.current.player;
    ctx.save(); ctx.globalAlpha = alpha; ctx.translate(pos.x + pl.width / 2, pos.y + pl.height / 2); ctx.rotate(rotation); ctx.scale(scaleX, scaleY);
    ctx.fillStyle = color; ctx.beginPath(); ctx.ellipse(0, 0, 16, 24, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = BANANA_COLORS.brown; ctx.fillRect(-2, -28, 4, 6);
    ctx.fillStyle = 'white'; ctx.beginPath(); ctx.arc(-6, -6, 5, 0, Math.PI*2); ctx.arc(6, -6, 5, 0, Math.PI*2); ctx.fill();
    ctx.fillStyle = 'black'; ctx.beginPath(); ctx.arc(-6, -6, 2.5, 0, Math.PI*2); ctx.arc(6, -6, 2.5, 0, Math.PI*2); ctx.fill();
    ctx.restore();
  };

  const draw = () => {
    const canvas = canvasRef.current; if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false }); if (!ctx) return;
    const g = gameRef.current;
    const isSecret = g.bananasCollected >= 1000;
    const sx = Math.round((Math.random() - 0.5) * g.screenShake);
    const sy = Math.round((Math.random() - 0.5) * g.screenShake);
    ctx.save(); ctx.translate(sx, sy); 
    const sky = ctx.createLinearGradient(0, 0, 0, CANVAS_HEIGHT);
    if (isSecret) { sky.addColorStop(0, '#1e1b4b'); sky.addColorStop(1, '#4c1d95'); } 
    else { sky.addColorStop(0, '#7dd3fc'); sky.addColorStop(1, '#fef08a'); }
    ctx.fillStyle = sky; ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    if (isSecret) { ctx.fillStyle = 'white'; for(let i=0; i<50; i++) { const x = (i * 137.5) % CANVAS_WIDTH; const y = (i * 222.2) % CANVAS_HEIGHT; const size = Math.abs(Math.sin(g.gameTime * 0.05 + i)) * 2; ctx.fillRect(x, y, size, size); } }
    ctx.save(); ctx.translate(-Math.round(g.cameraX * 0.2), 0);
    ctx.fillStyle = isSecret ? 'rgba(255,255,255,0.1)' : 'rgba(255,255,255,0.4)';
    for (const c of g.clouds) { ctx.save(); ctx.translate(c.pos.x, c.pos.y); ctx.scale(c.scale, c.scale); ctx.beginPath(); ctx.arc(0, 0, 20, 0, Math.PI * 2); ctx.arc(20, -10, 25, 0, Math.PI * 2); ctx.arc(45, 0, 20, 0, Math.PI * 2); ctx.fill(); ctx.restore(); }
    ctx.restore();
    ctx.save(); ctx.translate(-Math.round(g.cameraX), -Math.round(g.cameraY));
    
    let nextOffScreenPlatform: Platform | null = null;
    for (const p of g.platforms) {
        if (p.pos.x > g.cameraX + CANVAS_WIDTH) {
            nextOffScreenPlatform = p;
            break;
        }
    }

    for (const p of g.platforms) {
      ctx.save(); if (p.type === 'vanishing' && p.vanishingTime !== undefined) ctx.globalAlpha = p.vanishingTime / VANISH_DELAY;
      if (p.type === 'ice') { ctx.fillStyle = '#7dd3fc'; ctx.beginPath(); ctx.roundRect(p.pos.x, p.pos.y, p.width, p.height, 8); ctx.fill(); ctx.fillStyle = '#f0f9ff'; ctx.beginPath(); ctx.roundRect(p.pos.x, p.pos.y, p.width, 10, [8, 8, 0, 0]); ctx.fill(); }
      else if (p.type === 'bouncy') { ctx.fillStyle = '#fef3c7'; ctx.fillRect(p.pos.x + p.width * 0.3, p.pos.y + 10, p.width * 0.4, p.height - 10); ctx.fillStyle = '#f87171'; ctx.beginPath(); ctx.roundRect(p.pos.x, p.pos.y, p.width, 20, 10); ctx.fill(); ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(p.pos.x + p.width * 0.2, p.pos.y + 10, 4, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.arc(p.pos.x + p.width * 0.5, p.pos.y + 10, 5, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.arc(p.pos.x + p.width * 0.8, p.pos.y + 10, 4, 0, Math.PI * 2); ctx.fill(); }
      else { 
          if (isSecret) { ctx.fillStyle = '#facc15'; ctx.beginPath(); ctx.roundRect(p.pos.x, p.pos.y, p.width, p.height, 8); ctx.fill(); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.stroke(); } 
          else { ctx.fillStyle = p.type === 'moving' ? '#1e3a8a' : (p.type === 'vanishing' ? '#7c2d12' : '#451a03'); ctx.beginPath(); ctx.roundRect(p.pos.x, p.pos.y, p.width, p.height, 8); ctx.fill(); }
          if (p.type === 'normal' || p.type === 'moving') { ctx.fillStyle = isSecret ? '#fbbf24' : (p.type === 'moving' ? '#3b82f6' : '#22c55e'); ctx.beginPath(); ctx.roundRect(p.pos.x, p.pos.y, p.width, 12, [8, 8, 0, 0]); ctx.fill(); } 
      }
      ctx.restore();
    }

    for (const cp of g.checkpoints) { ctx.fillStyle = '#451a03'; ctx.fillRect(cp.pos.x, cp.pos.y, 6, cp.height); ctx.fillStyle = cp.reached ? '#facc15' : '#94a3b8'; ctx.beginPath(); ctx.moveTo(cp.pos.x + 6, cp.pos.y + 5); ctx.lineTo(cp.pos.x + 40, cp.pos.y + 25); ctx.lineTo(cp.pos.x + 6, cp.pos.y + 45); ctx.fill(); }
    for (const h of g.hazards) { if (h.type === 'spike') { ctx.fillStyle = '#475569'; for(let j=0; j<Math.floor(h.width/10); j++) { ctx.beginPath(); ctx.moveTo(h.pos.x + j*10, h.pos.y + h.height); ctx.lineTo(h.pos.x + j*10 + 5, h.pos.y); ctx.lineTo(h.pos.x + j*10 + 10, h.pos.y + h.height); ctx.fill(); } } else { drawEnemy(ctx, h, g.gameTime); } }
    for (const proj of g.projectiles) if (proj.active) { ctx.fillStyle = '#451a03'; ctx.beginPath(); ctx.arc(proj.pos.x + 11, proj.pos.y + 11, 11, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#fef3c7'; ctx.beginPath(); ctx.arc(proj.pos.x + 7, proj.pos.y + 7, 4, 0, Math.PI * 2); ctx.fill(); }
    for (const i of g.items) if (!i.collected) { ctx.save(); const bounce = Math.sin(g.gameTime * 0.1 + i.pos.x) * 5; ctx.translate(0, bounce); if (isSecret) { ctx.shadowColor = '#fff'; ctx.shadowBlur = 10; } ctx.font = '28px Fredoka One'; ctx.textAlign = 'center'; ctx.fillText(i.type === 'golden_banana' ? '🍌✨' : '🍌', i.pos.x + i.width/2, i.pos.y + i.height*0.8); ctx.restore(); }
    for (const p of g.particles) { ctx.save(); ctx.globalAlpha = Math.max(0, p.life); ctx.fillStyle = p.color; ctx.fillRect(p.pos.x, p.pos.y, p.size, p.size); ctx.restore(); }
    ctx.globalAlpha = 1.0; for (const t of g.trail) { drawPlayerPart(ctx, t.pos, t.rotation, t.scaleX, t.scaleY, '#fde68a', t.life * 0.4); }
    const pl = g.player; if (pl.invulnerable <= 0 || Math.floor(Date.now() / 100) % 2 === 0) drawPlayerPart(ctx, pl.pos, pl.rotation, pl.scaleX, pl.scaleY, pl.isDashing ? '#fef08a' : BANANA_COLORS.primary);
    ctx.restore();

    if (nextOffScreenPlatform && g.tutorialCompleted) {
        ctx.save();
        const arrowX = CANVAS_WIDTH - 40;
        const arrowY = nextOffScreenPlatform.pos.y - g.cameraY + 20;
        const pulse = Math.abs(Math.sin(g.gameTime * 0.1)) * 10;
        ctx.translate(arrowX - pulse, arrowY);
        ctx.fillStyle = BANANA_COLORS.primary;
        ctx.shadowColor = 'rgba(250, 204, 21, 0.8)';
        ctx.shadowBlur = 10;
        ctx.beginPath(); ctx.moveTo(0, -15); ctx.lineTo(20, 0); ctx.lineTo(0, 15); ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.font = 'bold 12px Quicksand'; ctx.textAlign = 'center'; ctx.fillText('NEXT', 0, 30);
        ctx.restore();
    }

    if (!g.tutorialCompleted) drawTutorialPrompt(ctx);
    if (g.damageOverlay > 0) { ctx.fillStyle = `rgba(239, 68, 68, ${g.damageOverlay * 0.3})`; ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT); }
    if (g.impactFlash > 0) { ctx.fillStyle = `rgba(255, 255, 255, ${g.impactFlash * 0.6})`; ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT); }
    if (isSecret) { ctx.fillStyle = 'white'; ctx.font = 'bold 24px Fredoka One'; ctx.textAlign = 'center'; ctx.shadowColor = '#000'; ctx.shadowBlur = 4; ctx.fillText('POTASSIUM OVERLOAD!!!', CANVAS_WIDTH / 2, 80); ctx.shadowBlur = 0; }
    ctx.restore(); 
  };

  useEffect(() => {
    const kd = (e: KeyboardEvent) => { initAudio(); gameRef.current.keys[e.key] = true; };
    const ku = (e: KeyboardEvent) => gameRef.current.keys[e.key] = false;
    const mm = (e: MouseEvent) => { const rect = canvasRef.current?.getBoundingClientRect(); if (rect) { const scaleX = CANVAS_WIDTH / rect.width; const scaleY = CANVAS_HEIGHT / rect.height; gameRef.current.mousePos = { x: (e.clientX - rect.left) * scaleX, y: (e.clientY - rect.top) * scaleY }; } };
    const md = () => { initAudio(); gameRef.current.mouseDown = true; };
    const mu = () => gameRef.current.mouseDown = false;
    window.addEventListener('keydown', kd); window.addEventListener('keyup', ku); window.addEventListener('mousemove', mm); window.addEventListener('mousedown', md); window.addEventListener('mouseup', mu);
    
    if (isActive) {
      initAudio(); startAmbient(); if (bgmEnabled) startBGM();
      // FULL RESET OF WORLD STATE
      gameRef.current.platforms = []; 
      gameRef.current.items = [];
      gameRef.current.checkpoints = [];
      gameRef.current.hazards = [];
      gameRef.current.projectiles = [];
      gameRef.current.lastPlatformX = 0;
      gameRef.current.platformsSinceLastCheckpoint = 0;
      gameRef.current.lastCheckpointPos = { x: 100, y: 300 };

      gameRef.current.tutorialCompleted = false; 
      gameRef.current.tutorialStep = 'welcome'; 
      gameRef.current.gameTime = 0;
      
      gameRef.current.player.pos = { x: 100, y: 300 }; 
      gameRef.current.player.vel = { x: 0, y: 0 }; 
      gameRef.current.player.lives = 3;
      gameRef.current.player.onGround = false;
      gameRef.current.player.isDashing = false;
      gameRef.current.player.extraJumps = 1;
      gameRef.current.player.invulnerable = 0;

      gameRef.current.cameraX = 0; 
      gameRef.current.cameraY = 0; 
      gameRef.current.score = 0; 
      gameRef.current.distance = 0;
      gameRef.current.bananasCollected = 0; 
      gameRef.current.particles = []; 
      gameRef.current.trail = []; 
      gameRef.current.isDying = false;
      
      requestRef.current = requestAnimationFrame(update);
    } else stopAudio();
    
    return () => { 
      window.removeEventListener('keydown', kd); 
      window.removeEventListener('keyup', ku); 
      window.removeEventListener('mousemove', mm); 
      window.removeEventListener('mousedown', md); 
      window.removeEventListener('mouseup', mu); 
      cancelAnimationFrame(requestRef.current); 
      stopAudio(); 
    };
  }, [isActive, update]);

  return <canvas ref={canvasRef} width={CANVAS_WIDTH} height={CANVAS_HEIGHT} className="bg-sky-200 block shadow-inner" />;
};

export default GameCanvas;
