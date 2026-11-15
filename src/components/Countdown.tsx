"use client";

import { useSyncExternalStore } from "react";

/**
 * Relógio compartilhado: um único "tique" por segundo para a página inteira.
 * O React lê a hora por aqui (useSyncExternalStore) em vez de guardar em useState,
 * assim o servidor e o navegador começam iguais e não há erro de hidratação.
 */
let now = Date.now();
let timer: ReturnType<typeof setInterval> | null = null;
const listeners = new Set<() => void>();

function subscribe(onTick: () => void) {
  now = Date.now();
  listeners.add(onTick);
  timer ??= setInterval(() => {
    now = Date.now();
    listeners.forEach((l) => l());
  }, 1000);
  return () => {
    listeners.delete(onTick);
    if (listeners.size === 0 && timer) {
      clearInterval(timer);
      timer = null;
    }
  };
}

const getNow = () => now;
// No servidor (e no primeiro desenho no navegador) não existe "agora": mostra os traços.
const getServerNow = () => null;

const two = (n: number) => String(n).padStart(2, "0");

/** Contagem regressiva até o início da festa. `target` é uma data ISO com fuso (ex.: 2026-11-21T22:00:00-03:00). */
export function Countdown({ target }: { target: string }) {
  const current = useSyncExternalStore<number | null>(subscribe, getNow, getServerNow);
  const ms = current === null ? null : new Date(target).getTime() - current;
  // A festa já começou: o contador some.
  if (ms !== null && ms <= 0) return null;

  const total = ms === null ? null : Math.floor(ms / 1000);
  const parts: [string, string][] = [
    [total === null ? "--" : two(Math.floor(total / 86400)), "dias"],
    [total === null ? "--" : two(Math.floor((total % 86400) / 3600)), "horas"],
    [total === null ? "--" : two(Math.floor((total % 3600) / 60)), "min"],
    [total === null ? "--" : two(total % 60), "seg"],
  ];
  const spoken =
    total === null
      ? "Contagem regressiva para a festa"
      : `Faltam ${Math.floor(total / 86400)} dias, ${Math.floor((total % 86400) / 3600)} horas e ${Math.floor((total % 3600) / 60)} minutos para a festa`;

  return (
    <div className="countdown-row" role="timer" aria-label={spoken}>
      <span className="countdown-lead" aria-hidden>
        Faltam
      </span>
      {parts.map(([value, unit]) => (
        <span className="countdown-box" key={unit} aria-hidden>
          <strong>{value}</strong>
          <small>{unit}</small>
        </span>
      ))}
    </div>
  );
}
