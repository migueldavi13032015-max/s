
import React, { useState, useCallback, useEffect, useRef } from 'react';
import GameCanvas from './components/GameCanvas';
import HUD from './components/HUD';
import { GameState, Language } from './types';
import { fetchBananaWisdom } from './services/geminiService';
import { TRANSLATIONS, CANVAS_WIDTH, CANVAS_HEIGHT } from './constants';

const App: React.FC = () => {
  const [gameState, setGameState] = useState<GameState>({
    score: 0,
    distance: 0,
    highScore: parseInt(localStorage.getItem('banana_high_score') || '0'),
    gameOver: false,
    wisdom: TRANSLATIONS[localStorage.getItem('banana_lang') as Language || 'en'].ready,
    loadingWisdom: false,
    lives: 3,
    language: (localStorage.getItem('banana_lang') as Language) || 'en',
    sfxEnabled: localStorage.getItem('banana_sfx') !== 'false',
    bgmEnabled: localStorage.getItem('banana_bgm') !== 'false',
  });

  const [isPlaying, setIsPlaying] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [scale, setScale] = useState(1);
  const containerRef = useRef<HTMLDivElement>(null);

  const t = TRANSLATIONS[gameState.language];

  useEffect(() => {
    const handleResize = () => {
      const padding = 20; 
      const availableWidth = window.innerWidth - padding * 2;
      const availableHeight = window.innerHeight - padding * 4;
      const scaleW = availableWidth / CANVAS_WIDTH;
      const scaleH = availableHeight / CANVAS_HEIGHT;
      const finalScale = Math.min(scaleW, scaleH);
      setScale(finalScale);
    };
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const handleGameOver = useCallback(async (score: number, distance: number) => {
    const currentHigh = parseInt(localStorage.getItem('banana_high_score') || '0');
    if (score > currentHigh) {
      localStorage.setItem('banana_high_score', score.toString());
    }

    setGameState(prev => ({ 
      ...prev, 
      score, 
      distance, 
      gameOver: true, 
      loadingWisdom: true,
      highScore: Math.max(prev.highScore, score)
    }));
    setIsPlaying(false);
    
    const wisdom = await fetchBananaWisdom(score, distance, gameState.language);
    setGameState(prev => ({ ...prev, wisdom, loadingWisdom: false }));
  }, [gameState.language]);

  const handleLifeUpdate = useCallback((lives: number) => {
    setGameState(prev => ({ ...prev, lives }));
  }, []);

  const handleProgressUpdate = useCallback((score: number, distance: number) => {
    setGameState(prev => ({ ...prev, score, distance }));
  }, []);

  const handleStart = () => {
    setGameState(prev => ({
      ...prev,
      score: 0,
      distance: 0,
      lives: 3,
      gameOver: false,
    }));
    setIsPlaying(true);
  };

  const setLanguage = (newLang: Language) => {
    localStorage.setItem('banana_lang', newLang);
    setGameState(prev => ({
      ...prev,
      language: newLang,
      wisdom: prev.gameOver ? prev.wisdom : TRANSLATIONS[newLang].ready
    }));
  };

  const toggleSFX = () => {
    const newVal = !gameState.sfxEnabled;
    localStorage.setItem('banana_sfx', newVal.toString());
    setGameState(prev => ({ ...prev, sfxEnabled: newVal }));
  };

  const toggleBGM = () => {
    const newVal = !gameState.bgmEnabled;
    localStorage.setItem('banana_bgm', newVal.toString());
    setGameState(prev => ({ ...prev, bgmEnabled: newVal }));
  };

  return (
    <div className="relative w-screen h-screen overflow-hidden flex flex-col items-center justify-center bg-[#fefce8] p-4">
      <HUD 
        score={gameState.score} 
        distance={gameState.distance} 
        lives={gameState.lives}
        isPlaying={isPlaying}
        language={gameState.language}
      />
      
      {!isPlaying && (
        <button 
          onClick={() => setShowSettings(true)}
          className="absolute top-4 right-4 z-[100] p-3 bg-yellow-400 rounded-2xl shadow-[0_6px_0_#ca8a04] hover:translate-y-[2px] active:translate-y-[4px] active:shadow-none transition-all text-yellow-900 border-2 border-white/50 group"
        >
          <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6 group-hover:rotate-90 transition-transform duration-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
          </svg>
        </button>
      )}

      {showSettings && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-yellow-950/60 backdrop-blur-lg">
          <div className="relative bg-white rounded-[3rem] p-1 shadow-2xl max-w-sm w-full border-b-[12px] border-yellow-500 overflow-visible animate-in zoom-in-90 duration-300">
            <div className="absolute -top-16 left-1/2 -translate-x-1/2 w-32 h-20 flex justify-center items-end pointer-events-none">
              <div className="relative w-16 h-24 bg-yellow-400 rounded-full border-4 border-yellow-600 flex flex-col items-center pt-4 shadow-inner animate-bounce">
                <div className="bg-white w-3 h-4 rounded-full absolute top-8 left-3"><div className="w-1 h-1 bg-black rounded-full absolute bottom-1 left-1"></div></div>
                <div className="bg-white w-3 h-4 rounded-full absolute top-8 right-3"><div className="w-1 h-1 bg-black rounded-full absolute bottom-1 left-1"></div></div>
                <div className="w-6 h-3 border-b-2 border-yellow-900 rounded-full mt-6"></div>
              </div>
            </div>
            <div className="h-24 bg-gradient-to-b from-yellow-300 to-yellow-400 flex items-center justify-center rounded-t-[2.5rem]">
              <h2 className="text-3xl font-game text-yellow-950 uppercase">{t.settings}</h2>
            </div>
            <div className="px-6 pb-8 pt-6 text-center space-y-6">
              
              <div className="space-y-4">
                <div className="text-yellow-800/40 font-black uppercase text-xs tracking-widest">{t.language}</div>
                <div className="relative bg-yellow-100 p-1.5 rounded-[2rem] flex gap-2 border-2 border-yellow-200/50 h-16 overflow-hidden">
                  <div className={`absolute top-1.5 bottom-1.5 w-[calc(50%-6px)] bg-white rounded-[1.5rem] shadow transition-all duration-300 ${gameState.language === 'en' ? 'left-1.5' : 'left-[calc(50%+4.5px)]'}`}></div>
                  <button onClick={() => setLanguage('en')} className={`relative z-10 flex-1 font-black text-sm ${gameState.language === 'en' ? "text-yellow-900" : "text-yellow-700/40"}`}>🇬🇧 EN</button>
                  <button onClick={() => setLanguage('pt')} className={`relative z-10 flex-1 font-black text-sm ${gameState.language === 'pt' ? "text-yellow-900" : "text-yellow-700/40"}`}>🇧🇷 PT</button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <div className="text-yellow-800/40 font-black uppercase text-[9px] tracking-widest">{t.sfx}</div>
                  <button onClick={toggleSFX} className={`w-full py-3 rounded-2xl font-black text-xs transition-all border-b-4 ${gameState.sfxEnabled ? 'bg-yellow-400 border-yellow-600 text-yellow-900' : 'bg-gray-200 border-gray-400 text-gray-500'}`}>
                    {gameState.sfxEnabled ? t.on : t.off}
                  </button>
                </div>
                <div className="space-y-2">
                  <div className="text-yellow-800/40 font-black uppercase text-[9px] tracking-widest">{t.bgm}</div>
                  <button onClick={toggleBGM} className={`w-full py-3 rounded-2xl font-black text-xs transition-all border-b-4 ${gameState.bgmEnabled ? 'bg-yellow-400 border-yellow-600 text-yellow-900' : 'bg-gray-200 border-gray-400 text-gray-500'}`}>
                    {gameState.bgmEnabled ? t.on : t.off}
                  </button>
                </div>
              </div>

              <button onClick={() => setShowSettings(false)} className="w-full py-4 bg-yellow-400 active:translate-y-2 text-yellow-950 font-game text-xl rounded-2xl shadow-[0_8px_0_#ca8a04] border-2 border-yellow-500 transition-all">OK!</button>
            </div>
          </div>
        </div>
      )}

      <div 
        ref={containerRef}
        style={{ 
          transform: `scale(${scale})`, 
          transformOrigin: 'center center',
          width: CANVAS_WIDTH,
          height: CANVAS_HEIGHT
        }}
        className="relative shadow-[0_30px_60px_-15px_rgba(0,0,0,0.5)] rounded-[3rem] overflow-hidden border-[12px] border-yellow-400 bg-white"
      >
        <GameCanvas 
          isActive={isPlaying} 
          onGameOver={handleGameOver}
          onLifeUpdate={handleLifeUpdate}
          onProgressUpdate={handleProgressUpdate}
          language={gameState.language}
          sfxEnabled={gameState.sfxEnabled}
          bgmEnabled={gameState.bgmEnabled}
        />

        {(!isPlaying) && (
          <div className="absolute inset-0 bg-black/70 flex flex-col items-center justify-center p-4 text-center backdrop-blur-md transition-all duration-500">
            <div className="flex flex-col items-center w-full max-w-2xl animate-in fade-in zoom-in-95 duration-700">
              
              <h1 className="font-game text-center mb-6">
                {gameState.gameOver ? (
                  <div className="text-7xl md:text-9xl text-red-500 drop-shadow-[0_12px_0_rgba(153,27,27,1)] animate-pulse">
                    {t.gameOver}
                  </div>
                ) : (
                  <div className="text-6xl md:text-8xl text-yellow-400 drop-shadow-[0_8px_0_rgba(133,77,14,1)] tracking-tighter leading-tight">
                    {t.title.split(' ')[0]}<br/>
                    <span className="text-5xl md:text-7xl text-white drop-shadow-[0_6px_0_rgba(133,77,14,1)]">{t.title.split(' ')[1]}</span>
                  </div>
                )}
              </h1>
              
              <div className="bg-white/95 backdrop-blur-xl p-6 rounded-[2.5rem] w-full shadow-2xl mb-8 border-b-8 border-yellow-200 relative">
                <div className="absolute -top-6 -right-6 text-6xl animate-bounce">🍌</div>
                <p className="text-[10px] uppercase tracking-widest text-yellow-600 font-black mb-2 opacity-60">
                  {gameState.loadingWisdom ? t.loadingWisdom : t.wisdomTitle}
                </p>
                <div className="min-h-[4rem] flex items-center justify-center px-4">
                   <p className="text-xl italic text-yellow-950 leading-relaxed font-bold">"{gameState.wisdom}"</p>
                </div>
                <div className="mt-6 grid grid-cols-2 gap-4 pt-4 border-t-2 border-yellow-50">
                  <div className="space-y-1 text-center">
                    <div className="text-[9px] uppercase text-yellow-600 font-black">{t.highScore}</div>
                    <div className="text-xl font-game text-yellow-900 leading-none">🏆 {gameState.highScore}</div>
                  </div>
                  <div className="space-y-1 text-center">
                    <div className="text-[9px] uppercase text-yellow-600 font-black">{gameState.gameOver ? "Final Run" : t.recentRun}</div>
                    <div className="text-xl font-game text-yellow-900 leading-none">🍌 {gameState.score}</div>
                  </div>
                </div>
              </div>

              <button 
                onClick={handleStart}
                className={`group relative px-16 py-6 font-game text-4xl rounded-full shadow-[0_12px_0_#ca8a04] border-b-4 border-yellow-500/30 transition-all mb-8 active:translate-y-2 ${
                   gameState.gameOver ? 'bg-red-500 text-white shadow-[0_12px_0_#991b1b]' : 'bg-yellow-400 text-yellow-950 shadow-[0_12px_0_#ca8a04]'
                }`}
              >
                {gameState.gameOver ? t.restart : t.start}
              </button>
              
              <div className="text-white/80 font-black text-[9px] uppercase tracking-widest bg-black/40 px-8 py-3 rounded-full backdrop-blur-md">
                {t.controls}
              </div>
            </div>
          </div>
        )}
      </div>

      <footer className="mt-4 text-yellow-800/30 font-black text-[10px] uppercase tracking-widest flex items-center gap-2">
        <div className="h-[1px] w-8 bg-yellow-800/10"></div>
        Gemini Banana Dash
        <div className="h-[1px] w-8 bg-yellow-800/10"></div>
      </footer>
    </div>
  );
};

export default App;
