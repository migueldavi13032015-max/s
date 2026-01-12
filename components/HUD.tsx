
import React from 'react';
import { Language } from '../types';
import { TRANSLATIONS } from '../constants';

interface HUDProps {
  score: number;
  distance: number;
  lives: number;
  isPlaying: boolean;
  language: Language;
}

const HUD: React.FC<HUDProps> = ({ score, distance, lives, isPlaying, language }) => {
  if (!isPlaying) return null;
  const t = TRANSLATIONS[language];

  return (
    <div className="fixed top-0 left-0 w-full p-6 flex flex-col pointer-events-none z-50 font-game">
      <div className="flex justify-between items-start w-full">
        <div className="flex flex-col gap-4">
          {/* Score Card - Glassmorphism */}
          <div className="bg-white/10 backdrop-blur-md px-6 py-4 rounded-[2rem] border border-white/20 shadow-[0_8px_32px_rgba(0,0,0,0.1)] flex items-center gap-4 transition-transform hover:scale-105">
            <div className="bg-yellow-400 p-2.5 rounded-2xl shadow-lg ring-4 ring-yellow-400/20 animate-bounce">
              <span className="text-2xl">🍌</span>
            </div>
            <div>
              <span className="text-yellow-900/40 uppercase tracking-widest text-[9px] block font-black">{t.score}</span>
              <div className="text-4xl text-yellow-950 drop-shadow-sm leading-none">{score}</div>
            </div>
          </div>
          
          {/* Lives - Heart style */}
          <div className="flex gap-2 px-2">
            {[...Array(3)].map((_, i) => (
              <div 
                key={i} 
                className={`text-3xl transition-all duration-700 transform ${
                  i < lives 
                    ? "scale-100 drop-shadow-[0_4px_10px_rgba(250,204,21,0.5)] rotate-0" 
                    : "scale-75 grayscale opacity-10 rotate-45"
                }`}
              >
                🍌
              </div>
            ))}
          </div>
        </div>

        {/* Distance Card */}
        <div className="bg-white/10 backdrop-blur-md px-8 py-4 rounded-[2rem] border border-white/20 shadow-[0_8px_32px_rgba(0,0,0,0.1)] text-right">
          <span className="text-yellow-900/40 uppercase tracking-widest text-[9px] block font-black">{t.distance}</span>
          <div className="text-5xl text-yellow-950 leading-none">
            {Math.floor(distance)}<span className="text-xl ml-1 text-yellow-900/30 italic">{t.meters}</span>
          </div>
        </div>
      </div>

      {/* Progress Bar to next Checkpoint (Visual logic only for flavor) */}
      <div className="absolute bottom-10 left-1/2 -translate-x-1/2 w-64 h-3 bg-black/10 rounded-full overflow-hidden backdrop-blur-sm border border-white/10">
        <div 
          className="h-full bg-gradient-to-r from-yellow-400 to-yellow-200 transition-all duration-500"
          style={{ width: `${(distance % 50) * 2}%` }}
        ></div>
      </div>
    </div>
  );
};

export default HUD;
