# MotoRannerGame

Раннер 9:16 (360×640) на HTML5 Canvas и чистом ES-модульном JS без зависимостей: байкер уходит от полиции, объезжает трафик, светофорные переходы и лужи масла. Построен по архитектуре «чёрные ящики и контракты» для лёгкого встраивания в React 18 + Vite 4 (`asidwolf.pages.dev`).

## Запуск локально
Из корня репозитория (ES-модулям нужен HTTP):
```bash
python3 -m http.server 8080
```
Открыть `http://localhost:8080`.

## Проверка
```bash
npm test
```

## Встраивание в сайт (React 18 + Vite 4)
В React-компоненте монтируем в `ref` контейнера с очисткой в `useEffect` (клавиши сфокусированы на игре и не скроллят страницу):
```jsx
import { useEffect, useRef } from 'react';
import { mountMotoRunner } from 'moto-runner-game';

export function MotoRunnerEmbed({ locale = 'ru', onGameOver, onScore }) {
  const boxRef = useRef(null);
  const ctrlRef = useRef(null);

  useEffect(() => {
    const ctrl = mountMotoRunner(boxRef.current, {
      storageKey: 'asidwolf_moto_recs',
      locale,
      focusScoped: true,
      pauseOnBlur: true,
      onGameOver,
      onScore
    });
    ctrlRef.current = ctrl;
    return () => ctrl.destroy();
  }, [onGameOver, onScore]);

  useEffect(() => {
    ctrlRef.current?.setLocale(locale);
  }, [locale]);

  return (
    <div style={{ width: '100%', maxWidth: 360, margin: '0 auto' }}>
      <div ref={boxRef} style={{ width: '100%', aspectRatio: '9 / 16' }} />
      <button type="button" onClick={() => ctrlRef.current?.toggleFullscreen()}>Fullscreen</button>
      <button type="button" onClick={() => ctrlRef.current?.toggleMute()}>Sound</button>
    </div>
  );
}
```

## Структура кода и прогрессия
- `src/profiles.js` — профиль данных (`VIEW`, темы, трафик, баланс, дерево из 12 мотоциклов, профили уровней `LEVEL_PROFILES`, экономика `calcLevelPayout`, `I18N` RU/EN).
- `src/bus.js` — коммутатор событий (`n–n`).
- `src/store.js` — хранилище экрана, забега, гаража (баланс, покупки, тюнинг), локали, звука и топ-10 рекордов.
- `src/input.js` — датчик указателя, клавиатуры (`preventDefault`, `focusScoped`) и `visibilitychange`.
- `src/simulation.js` — обработчик физики классов байков, плохого покрытия (`rough`), фарма монет (`$0.10` + комбо-тиры 10/25/50/100), ИИ полиции, ДТП, переходов и выплат.
- `src/sprites.js` — процедурный генератор векторных моделек (6 силуэтов байков, вращающиеся монеты, машины, ямы, декор) с 2× offscreen-кэшем.
- `src/renderer.js` — исполнитель Canvas2D (HiDPI, Z-order слои, анимации тиров, экран гаража с описаниями веток и тюнингом, HUD).
- `src/audio.js` — процедурный WebAudio-синтезатор (8-бит рок-секвенсор 148 BPM и 8-бит SFX бонусов).
- `src/engine.js` — сборка блоков, плавный 60/120 Гц цикл и API `mountMotoRunner` (`start`, `pause`, `resume`, `nextLevel`, `openGarage`, `getGarage`, `buyBike`, `selectBike`, `upgradeBike`, `repairBike`, `setLocale`, `toggleMute`, `toggleFullscreen`, `getState`, `destroy`).
