// Standalone-точка входа и глобальный адаптер window.MotoRunnerGame
import { mountMotoRunner } from './src/engine.js';

export { mountMotoRunner };
export const MotoRunnerGame = { mount: mountMotoRunner };

if (typeof window !== 'undefined') window.MotoRunnerGame = MotoRunnerGame;

if (typeof document !== 'undefined') {
  const auto = document.getElementById('c');
  if (auto && !(auto.dataset && auto.dataset.motoMounted)) {
    if (auto.dataset) auto.dataset.motoMounted = '1';
    mountMotoRunner(auto);
  }
}
